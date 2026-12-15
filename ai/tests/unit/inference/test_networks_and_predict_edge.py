"""Unit tests for AI network architectures, GSMOCNN v8 service helpers, app edge cases, and CLI predictor."""

from __future__ import annotations

import hashlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import torch
import torch.nn as nn
from fastapi.testclient import TestClient
from PIL import Image

from ai import predict
from ai.configs import config
from ai.networks.convnext import ConvNeXtLeafClassifier, build_model
from ai.networks.dinov2_base_kd import Dinov2BaseKdNet, UnifiedV9_1Head
from ai.networks.gsmocnn_v8 import CBAMBlock, GsmoV8Net, PmjdmV8Net
from ai.service.app import create_app, validate_image
from ai.service.gsmocnn_v8 import (
    CLASS_NAMES,
    EXPECTED_ENSEMBLE,
    GsmocnnV8Predictor,
    _make_transform,
    rank_tomato_predictions,
)


class _TinyConvNeXtStub(nn.Module):
    def __init__(self, num_classes: int) -> None:
        super().__init__()
        self.head = nn.Linear(3, num_classes)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.head(x.mean(dim=(-2, -1)))


class _TinyDualBranchStub(nn.Module):
    def __init__(self, num_plants: int = 2, num_diseases: int = 11) -> None:
        super().__init__()
        self.plant = nn.Linear(3, num_plants)
        self.disease = nn.Linear(3, num_diseases)

    def forward(self, x: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        pooled = x.mean(dim=(-2, -1))
        return self.plant(pooled), self.disease(pooled)


class _FakeTimmBackbone(nn.Module):
    def __init__(self, dim: int = 16) -> None:
        super().__init__()
        self.num_features = dim
        self.num_prefix_tokens = 1
        self.proj = nn.Linear(3, dim)

    def forward_features(self, images: torch.Tensor) -> torch.Tensor:
        pooled = images.mean(dim=(-2, -1))
        token = self.proj(pooled).unsqueeze(1)
        return token.repeat(1, 5, 1)


class NetworkArchitectureTests(unittest.TestCase):
    def test_convnext_classifier_forward_freeze_unfreeze_and_pretrained_branch(self) -> None:
        model = build_model(num_classes=4, pretrained=False, device=torch.device("cpu"))
        self.assertIsInstance(model, ConvNeXtLeafClassifier)
        outputs = model(torch.randn(1, 3, 64, 64))
        self.assertEqual(tuple(outputs.shape), (1, 4))

        model.freeze_backbone()
        self.assertTrue(all(not p.requires_grad for p in model.backbone.features.parameters()))
        model.unfreeze_all()
        self.assertTrue(all(p.requires_grad for p in model.parameters()))

        fake_backbone = nn.Module()
        fake_backbone.features = nn.Linear(3, 8)
        fake_backbone.classifier = nn.ModuleList([nn.Identity(), nn.Identity(), nn.Linear(8, 2)])
        with mock.patch("ai.networks.convnext.convnext_tiny", return_value=fake_backbone) as mocked:
            ConvNeXtLeafClassifier(num_classes=3, pretrained=True)
            mocked.assert_called_once()

    def test_gsmocnn_v8_blocks_and_networks_forward(self) -> None:
        cbam = CBAMBlock(16)
        feat = cbam(torch.randn(1, 16, 8, 8))
        self.assertEqual(tuple(feat.shape), (1, 16, 8, 8))

        gsmo = GsmoV8Net(num_plants=2, num_diseases=len(CLASS_NAMES)).eval()
        with torch.no_grad():
            p_out, d_out = gsmo(torch.randn(1, 3, 299, 299))
        self.assertEqual(tuple(p_out.shape), (1, 2))
        self.assertEqual(tuple(d_out.shape), (1, len(CLASS_NAMES)))

        pmjdm = PmjdmV8Net(num_plants=2, num_diseases=len(CLASS_NAMES)).eval()
        with torch.no_grad():
            p2, d2 = pmjdm(torch.randn(1, 3, 224, 224))
        self.assertEqual(tuple(p2.shape), (1, 2))
        self.assertEqual(tuple(d2.shape), (1, len(CLASS_NAMES)))

    def test_dinov2_linear_head_and_non_dinov2_backbone_branch(self) -> None:
        head = UnifiedV9_1Head(in_dim=32, num_plants=2, num_diseases=11, use_cosine=False).eval()
        p_out, d_out = head(torch.randn(2, 32))
        self.assertEqual(tuple(p_out.shape), (2, 2))
        self.assertEqual(tuple(d_out.shape), (2, 11))

        with mock.patch("ai.networks.dinov2_base_kd.timm.create_model", return_value=_FakeTimmBackbone(16)) as mocked:
            net = Dinov2BaseKdNet(backbone_name="custom_vit", use_cosine=False).eval()
            _, kwargs = mocked.call_args
            self.assertNotIn("img_size", kwargs)
            p_net, d_net = net(torch.randn(1, 3, 32, 32))
            self.assertEqual(tuple(p_net.shape), (1, 2))
            self.assertEqual(tuple(d_net.shape), (1, 11))


class GsmocnnServiceAndAppEdgeTests(unittest.TestCase):
    def test_rank_tomato_predictions_rejects_wrong_shape(self) -> None:
        with self.assertRaises(ValueError):
            rank_tomato_predictions(torch.ones(5), top_k=3)

    def test_gsmocnn_predictor_rejects_incompatible_ensemble_and_runs_predict_image(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            bad_manifest = json.dumps({**EXPECTED_ENSEMBLE, "alpha": 0.9}).encode("utf-8")
            (root / "ensemble.json").write_bytes(bad_manifest)
            with mock.patch("ai.service.gsmocnn_v8._verify_artifact"):
                with self.assertRaises(ValueError):
                    GsmocnnV8Predictor(artifact_dir=root)

            good_manifest = json.dumps(EXPECTED_ENSEMBLE).encode("utf-8")
            (root / "ensemble.json").write_bytes(good_manifest)
            gsmo_stub = _TinyDualBranchStub()
            pmjdm_stub = _TinyDualBranchStub()
            torch.save({"model_state": gsmo_stub.state_dict()}, root / "gsmo.pth")
            torch.save({"model_state": pmjdm_stub.state_dict()}, root / "pmjdm_inspired.pth")

            img_path = root / "leaf.png"
            Image.new("RGB", (32, 32), color=(40, 120, 40)).save(img_path)

            transform = _make_transform(32)
            self.assertEqual(tuple(transform(Image.new("RGB", (16, 16))).shape), (3, 32, 32))

            with (
                mock.patch("ai.service.gsmocnn_v8._verify_artifact"),
                mock.patch("ai.service.gsmocnn_v8.GsmoV8Net", return_value=_TinyDualBranchStub()),
                mock.patch("ai.service.gsmocnn_v8.PmjdmV8Net", return_value=_TinyDualBranchStub()),
                mock.patch("ai.service.gsmocnn_v8._make_transform", return_value=_make_transform(32)),
            ):
                predictor = GsmocnnV8Predictor(artifact_dir=root)
                probs = predictor.predict_image(img_path)
                self.assertEqual(tuple(probs.shape), (len(CLASS_NAMES),))
                self.assertAlmostEqual(float(probs.sum().item()), 1.0, places=5)

    def test_app_validate_image_rejects_bmp_and_unsupported_content_type(self) -> None:
        bmp_buf = io.BytesIO()
        Image.new("RGB", (16, 16), color=(10, 20, 30)).save(bmp_buf, format="BMP")
        self.assertFalse(validate_image(bmp_buf.getvalue()))

        class _ReadyModel:
            model_version = "dinov2-base-kd"

            def predict_image(self, image_path: Path) -> torch.Tensor:
                probs = torch.zeros(len(CLASS_NAMES))
                probs[0] = 1.0
                return probs

        app = create_app(model_factory=lambda **_: _ReadyModel())
        with TestClient(app) as client:
            res = client.post(
                "/predict",
                files={"file": ("note.txt", b"hello", "text/plain")},
            )
            self.assertEqual(res.status_code, 415)
            self.assertEqual(res.json()["error"]["code"], "UNSUPPORTED_IMAGE")


class PredictCliAndEdgeTests(unittest.TestCase):
    def _save_stub_checkpoint(
        self,
        path: Path,
        *,
        idx_to_info: dict | None,
        task: str = "compound",
        dataset_version: str = "v1.4",
    ) -> None:
        stub = _TinyConvNeXtStub(num_classes=2)
        payload = {
            "num_classes": 2,
            "task": task,
            "dataset_version": dataset_version,
            "model_state_dict": stub.state_dict(),
        }
        if idx_to_info is not None:
            payload["idx_to_info"] = idx_to_info
        torch.save(payload, path)

    def test_leaf_predictor_errors_label_map_fallback_and_allowed_labels_empty(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with self.assertRaises(FileNotFoundError):
                predict.LeafDiseasePredictor(root / "missing.pth")

            ckpt = root / "model.pth"
            self._save_stub_checkpoint(ckpt, idx_to_info=None, task="disease")
            label_map = root / "label_map.json"
            label_map.write_text(
                json.dumps(
                    {
                        "idx_to_info": {
                            "0": {"plant": "Ca_chua", "disease": "Khoe_manh", "label": "Khoe_manh"},
                            "1": {"plant": "Ca_chua", "disease": "Chay_la_som", "label": "Chay_la_som"},
                        }
                    }
                ),
                encoding="utf-8",
            )
            img_path = root / "leaf.jpg"
            Image.new("RGB", (32, 32), color=(30, 140, 30)).save(img_path)

            with (
                mock.patch.object(config, "LABEL_MAP_PATH", label_map),
                mock.patch("ai.predict.build_model", side_effect=lambda num_classes, **_: _TinyConvNeXtStub(num_classes)),
            ):
                predictor = predict.LeafDiseasePredictor(ckpt)
                with self.assertRaises(FileNotFoundError):
                    predictor.predict_image(root / "missing.jpg")
                with self.assertRaises(ValueError):
                    predictor.predict_image(img_path, allowed_labels={"Khong_ton_tai"})

                result = predictor.predict_image(img_path, top_k=2, allowed_labels={"Khoe_manh"})
                self.assertEqual(result["disease"], "Khoe_manh")
                predict.print_single_result(result)

    def test_combined_predictor_validation_and_cli_main_paths(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            plant_ckpt = root / "plant.pth"
            disease_ckpt = root / "disease.pth"
            self._save_stub_checkpoint(
                plant_ckpt,
                idx_to_info={
                    "0": {"plant": "Ca_chua", "disease": "Ca_chua", "label": "Ca_chua"},
                    "1": {"plant": "UnknownPlant", "disease": "UnknownPlant", "label": "UnknownPlant"},
                },
                task="plant",
            )
            self._save_stub_checkpoint(
                disease_ckpt,
                idx_to_info={
                    "0": {"plant": "Ca_chua", "disease": "Khoe_manh", "label": "Khoe_manh"},
                    "1": {"plant": "Ca_chua", "disease": "Chay_la_som", "label": "Chay_la_som"},
                },
                task="disease",
            )
            img_path = root / "leaf.jpg"
            Image.new("RGB", (32, 32), color=(30, 140, 30)).save(img_path)

            with mock.patch(
                "ai.predict.build_model",
                side_effect=lambda num_classes, **_: _TinyConvNeXtStub(num_classes),
            ):
                combined = predict.CombinedPlantDiseasePredictor(plant_ckpt, disease_ckpt)
                with self.assertRaises(ValueError):
                    combined.predict_image(img_path, top_k=0)

                # Force UnknownPlant to trigger unknown plant error
                with mock.patch.object(
                    combined.plant_predictor,
                    "predict_image",
                    return_value={
                        "image_path": str(img_path),
                        "plant": "UnknownPlant",
                        "confidence": 99.0,
                        "top_predictions": [{"plant": "UnknownPlant", "confidence": 99.0}],
                    },
                ):
                    with self.assertRaises(ValueError):
                        combined.predict_image(img_path, top_k=1)

                # Valid combined output + print_combined_result
                with mock.patch.object(
                    combined.plant_predictor,
                    "predict_image",
                    return_value={
                        "image_path": str(img_path),
                        "plant": "Ca_chua",
                        "confidence": 95.0,
                        "top_predictions": [{"plant": "Ca_chua", "confidence": 95.0}],
                    },
                ):
                    res = combined.predict_image(img_path, top_k=1)
                    self.assertEqual(res["plant"], "Ca_chua")
                    predict.print_combined_result(res)

                # CLI main(): single checkpoint path
                with mock.patch.object(
                    sys, "argv", ["predict.py", "--image", str(img_path), "--checkpoint", str(disease_ckpt), "--topk", "1"]
                ):
                    predict.main()

                # CLI main(): combined path (mock CombinedPlantDiseasePredictor)
                with (
                    mock.patch.object(sys, "argv", ["predict.py", "--image", str(img_path)]),
                    mock.patch("ai.predict.CombinedPlantDiseasePredictor") as cls_mock,
                ):
                    cls_mock.return_value.predict_image.return_value = res
                    predict.main()

                # CLI main(): error path exits with code 1
                with mock.patch.object(
                    sys, "argv", ["predict.py", "--image", str(root / "no.jpg"), "--checkpoint", str(disease_ckpt)]
                ):
                    with self.assertRaises(SystemExit) as ctx:
                        predict.main()
                    self.assertEqual(ctx.exception.code, 1)


if __name__ == "__main__":
    unittest.main()
