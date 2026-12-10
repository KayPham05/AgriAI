"""Unit tests for DINOv2 Base KD network, predictor, and model selection."""

import hashlib
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import torch
from fastapi.testclient import TestClient
from PIL import Image

from ai.networks.dinov2_base_kd import Dinov2BaseKdNet
from ai.service.app import create_app
from ai.service.dinov2_base_kd import (
    ARTIFACT_SHA256,
    BACKBONE_NAME,
    CHECKPOINT_FILENAME,
    IMAGE_SIZE,
    MODEL_VERSION,
    PLANT_GATE_WEIGHT,
    AspectPadResize,
    Dinov2BaseKdPredictor,
)
from ai.service.gsmocnn_v8 import CLASS_NAMES, OUTSIDE_INDEX


def _make_jpeg_bytes(size: tuple[int, int] = (32, 32)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, color="green").save(buffer, format="JPEG")
    return buffer.getvalue()


def _make_png_bytes(size: tuple[int, int]) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, color=(20, 180, 40)).save(buffer, format="PNG")
    return buffer.getvalue()


class _StubModel(torch.nn.Module):
    def __init__(self, plant_logits: list[float], disease_logits: list[float]):
        super().__init__()
        self._plant = torch.tensor([plant_logits], dtype=torch.float32)
        self._disease = torch.tensor([disease_logits], dtype=torch.float32)
        self.seen_shapes: list[tuple[int, ...]] = []

    def forward(self, images: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        self.seen_shapes.append(tuple(images.shape))
        return self._plant.to(images.device), self._disease.to(images.device)


class AspectPadResizeTests(unittest.TestCase):
    def test_pads_rectangular_image_to_square_with_fill_color(self):
        resize = AspectPadResize(size=IMAGE_SIZE)
        image = Image.new("RGB", (400, 200), color=(10, 200, 30))
        result = resize(image)
        self.assertEqual(result.size, (IMAGE_SIZE, IMAGE_SIZE))
        # Top-left corner must be padding fill (124, 116, 104)
        self.assertEqual(result.getpixel((0, 0)), (124, 116, 104))
        # Center pixel must be from the original green image
        self.assertEqual(result.getpixel((IMAGE_SIZE // 2, IMAGE_SIZE // 2)), (10, 200, 30))

    def test_returns_square_image_of_target_size_unchanged(self):
        resize = AspectPadResize(size=IMAGE_SIZE)
        image = Image.new("RGB", (IMAGE_SIZE, IMAGE_SIZE), color=(5, 6, 7))
        result = resize(image)
        self.assertEqual(result.size, (IMAGE_SIZE, IMAGE_SIZE))
        self.assertEqual(result.getpixel((0, 0)), (5, 6, 7))

    def test_clamps_extreme_landscape_and_portrait_aspect_ratios_to_at_least_1px(self):
        resize = AspectPadResize(size=IMAGE_SIZE)
        mid = (IMAGE_SIZE - 1) // 2
        for dimensions in ((799, 1), (1, 799)):
            with self.subTest(dimensions=dimensions):
                image = Image.new("RGB", dimensions, color=(10, 200, 30))
                result = resize(image)
                self.assertEqual(result.size, (IMAGE_SIZE, IMAGE_SIZE))
                self.assertEqual(result.getpixel((0, 0)), (124, 116, 104))
                self.assertEqual(result.getpixel((mid, mid)), (10, 200, 30))


class Dinov2BaseKdNetworkTests(unittest.TestCase):
    def test_network_forward_returns_plant_and_disease_logits(self):
        class _FakeBackbone(torch.nn.Module):
            num_features = 16
            num_prefix_tokens = 5

            def forward_features(self, x: torch.Tensor) -> torch.Tensor:
                batch = x.shape[0]
                return torch.ones((batch, 9, self.num_features), dtype=x.dtype, device=x.device)

        with patch("ai.networks.dinov2_base_kd.timm.create_model", return_value=_FakeBackbone()) as create:
            net = Dinov2BaseKdNet(backbone_name=BACKBONE_NAME, img_size=IMAGE_SIZE)
            plant, disease = net(torch.zeros((2, 3, IMAGE_SIZE, IMAGE_SIZE)))

        create.assert_called_once_with(
            BACKBONE_NAME,
            pretrained=False,
            num_classes=0,
            img_size=IMAGE_SIZE,
        )
        self.assertEqual(tuple(plant.shape), (2, 2))
        self.assertEqual(tuple(disease.shape), (2, len(CLASS_NAMES)))


class Dinov2BaseKdPredictorTests(unittest.TestCase):
    def test_rejects_missing_or_corrupt_checkpoint(self):
        with tempfile.TemporaryDirectory() as directory:
            artifact_dir = Path(directory)
            with self.assertRaises(FileNotFoundError):
                Dinov2BaseKdPredictor(artifact_dir=artifact_dir)

            (artifact_dir / CHECKPOINT_FILENAME).write_bytes(b"corrupt weights")
            with self.assertRaises(ValueError):
                Dinov2BaseKdPredictor(artifact_dir=artifact_dir)

    def test_rejects_mismatched_backbone_or_image_size_metadata(self):
        payload = b"valid-bytes-fixture"
        checksum = {CHECKPOINT_FILENAME: hashlib.sha256(payload).hexdigest()}
        for bad_meta in (
            {"backbone": "wrong-backbone", "size": IMAGE_SIZE, "model_state": {}},
            {"backbone": BACKBONE_NAME, "size": 224, "model_state": {}},
        ):
            with self.subTest(bad_meta=bad_meta), tempfile.TemporaryDirectory() as directory:
                (Path(directory) / CHECKPOINT_FILENAME).write_bytes(payload)
                with (
                    patch.dict(ARTIFACT_SHA256, checksum),
                    patch("ai.service.dinov2_base_kd.torch.load", return_value=bad_meta),
                ):
                    with self.assertRaises(ValueError):
                        Dinov2BaseKdPredictor(artifact_dir=Path(directory))

    def test_loads_strict_weights_only_and_predicts_with_tta_and_plant_gate(self):
        payload = b"valid-dinov2-fixture"
        checksum = {CHECKPOINT_FILENAME: hashlib.sha256(payload).hexdigest()}
        state = {
            "backbone": BACKBONE_NAME,
            "size": IMAGE_SIZE,
            "mean": [0.485, 0.456, 0.406],
            "std": [0.229, 0.224, 0.225],
            "model_state": {"weight": torch.ones(1)},
        }
        # High tomato probability (p_tomato > 0.7), disease 0 highest
        stub = _StubModel(
            plant_logits=[3.0, -3.0],
            disease_logits=[4.0, 1.0, 0.0, *([-1.0] * 7), -2.0],
        )

        with tempfile.TemporaryDirectory() as directory:
            artifact_dir = Path(directory)
            (artifact_dir / CHECKPOINT_FILENAME).write_bytes(payload)
            image_path = artifact_dir / "leaf.jpg"
            image_path.write_bytes(_make_jpeg_bytes((120, 80)))

            with (
                patch.dict(ARTIFACT_SHA256, checksum),
                patch("ai.service.dinov2_base_kd.torch.load", return_value=state) as load,
                patch("ai.service.dinov2_base_kd.Dinov2BaseKdNet", return_value=stub),
                patch.object(stub, "load_state_dict") as load_sd,
            ):
                predictor = Dinov2BaseKdPredictor(artifact_dir=artifact_dir)
                probabilities = predictor.predict_image(image_path)

        load.assert_called_once()
        self.assertEqual(load.call_args.kwargs, {"map_location": "cpu", "weights_only": True})
        load_sd.assert_called_once_with(state["model_state"], strict=True)
        self.assertEqual(predictor.model_version, MODEL_VERSION)
        self.assertEqual(len(stub.seen_shapes), 2)
        self.assertEqual(stub.seen_shapes[0], (1, 3, IMAGE_SIZE, IMAGE_SIZE))
        self.assertEqual(probabilities.shape, (len(CLASS_NAMES),))
        self.assertAlmostEqual(probabilities.sum().item(), 1.0, places=6)
        self.assertEqual(probabilities.argmax().item(), 0)

        # Verify exact PLANT_GATE_WEIGHT math
        p_log = torch.tensor([[3.0, -3.0]]).log_softmax(dim=1)
        d_log = torch.tensor([[4.0, 1.0, 0.0, *([-1.0] * 7), -2.0]]).log_softmax(dim=1)
        expected_scores = torch.tensor(
            [PLANT_GATE_WEIGHT * p_log[0, 0] + d_log[0, i] for i in range(10)]
            + [PLANT_GATE_WEIGHT * p_log[0, 1] + d_log[0, 10]]
        ).softmax(dim=0)
        self.assertTrue(torch.allclose(probabilities, expected_scores, atol=1e-5))

    def test_tau_plant_gate_rejects_low_tomato_probability(self):
        payload = b"valid-dinov2-fixture"
        checksum = {CHECKPOINT_FILENAME: hashlib.sha256(payload).hexdigest()}
        state = {
            "backbone": BACKBONE_NAME,
            "size": IMAGE_SIZE,
            "mean": [0.485, 0.456, 0.406],
            "std": [0.229, 0.224, 0.225],
            "model_state": {},
        }
        # p_tomato = softmax([0.5, 0.0])[0] ~= 0.622 < 0.70, even though disease 0 is high
        stub = _StubModel(
            plant_logits=[0.5, 0.0],
            disease_logits=[5.0, *([0.0] * 9), -1.0],
        )

        with tempfile.TemporaryDirectory() as directory:
            artifact_dir = Path(directory)
            (artifact_dir / CHECKPOINT_FILENAME).write_bytes(payload)
            image_path = artifact_dir / "ambiguous.jpg"
            image_path.write_bytes(_make_jpeg_bytes())

            with (
                patch.dict(ARTIFACT_SHA256, checksum),
                patch("ai.service.dinov2_base_kd.torch.load", return_value=state),
                patch("ai.service.dinov2_base_kd.Dinov2BaseKdNet", return_value=stub),
                patch.object(stub, "load_state_dict"),
            ):
                predictor = Dinov2BaseKdPredictor(artifact_dir=artifact_dir)
                probabilities = predictor.predict_image(image_path)

        self.assertEqual(probabilities.shape, (len(CLASS_NAMES),))
        self.assertAlmostEqual(probabilities.sum().item(), 1.0, places=6)
        self.assertEqual(probabilities.argmax().item(), OUTSIDE_INDEX)

    def test_extreme_aspect_ratio_pngs_succeed_on_both_http_endpoints(self):
        payload = b"valid-dinov2-fixture"
        checksum = {CHECKPOINT_FILENAME: hashlib.sha256(payload).hexdigest()}
        state = {
            "backbone": BACKBONE_NAME,
            "size": IMAGE_SIZE,
            "mean": [0.485, 0.456, 0.406],
            "std": [0.229, 0.224, 0.225],
            "model_state": {},
        }
        stub = _StubModel(
            plant_logits=[3.0, -3.0],
            disease_logits=[4.0, 1.0, 0.0, *([-1.0] * 7), -2.0],
        )

        with tempfile.TemporaryDirectory() as directory:
            artifact_dir = Path(directory)
            (artifact_dir / CHECKPOINT_FILENAME).write_bytes(payload)
            with (
                patch.dict(ARTIFACT_SHA256, checksum),
                patch("ai.service.dinov2_base_kd.torch.load", return_value=state),
                patch("ai.service.dinov2_base_kd.Dinov2BaseKdNet", return_value=stub),
                patch.object(stub, "load_state_dict"),
            ):
                predictor = Dinov2BaseKdPredictor(artifact_dir=artifact_dir)

            with TestClient(create_app(lambda **_kwargs: predictor)) as client:
                for dimensions in ((799, 1), (1, 799)):
                    png_bytes = _make_png_bytes(dimensions)
                    for route, field in (("/predict", "file"), ("/v1/predictions", "image")):
                        with self.subTest(dimensions=dimensions, route=route):
                            response = client.post(
                                route,
                                files={field: ("extreme.png", png_bytes, "image/png")},
                            )
                            self.assertEqual(response.status_code, 200, response.text)


class ModelSelectionAppTests(unittest.TestCase):
    def test_app_defaults_to_dinov2_base_kd_and_supports_gsmocnn_v8_rollback(self):
        class _FakeDino:
            model_version = "dinov2-base-kd"

            def predict_image(self, _path):
                return torch.tensor([0.85, 0.1, 0.04, *([0.0] * 7), 0.01])

        class _FakeGsmo:
            model_version = "gsmocnn-v8"

            def predict_image(self, _path):
                return torch.tensor([0.85, 0.1, 0.04, *([0.0] * 7), 0.01])

        with (
            patch.dict("os.environ", {}, clear=False),
            patch("ai.service.app.Dinov2BaseKdPredictor", return_value=_FakeDino()) as dino_cls,
            patch("ai.service.app.GsmocnnV8Predictor", return_value=_FakeGsmo()) as gsmo_cls,
        ):
            import os

            os.environ.pop("AGRIVISION_MODEL_VERSION", None)
            with TestClient(create_app()) as client:
                response = client.post(
                    "/v1/predictions",
                    files={"image": ("leaf.jpg", _make_jpeg_bytes(), "image/jpeg")},
                )
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json()["modelVersion"], "dinov2-base-kd")
            dino_cls.assert_called_once()
            gsmo_cls.assert_not_called()

        with (
            patch.dict("os.environ", {"AGRIVISION_MODEL_VERSION": "gsmocnn-v8"}),
            patch("ai.service.app.Dinov2BaseKdPredictor", return_value=_FakeDino()) as dino_cls,
            patch("ai.service.app.GsmocnnV8Predictor", return_value=_FakeGsmo()) as gsmo_cls,
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/v1/predictions",
                    files={"image": ("leaf.jpg", _make_jpeg_bytes(), "image/jpeg")},
                )
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json()["modelVersion"], "gsmocnn-v8")
            gsmo_cls.assert_called_once()
            dino_cls.assert_not_called()

    def test_app_reports_unavailable_for_unknown_model_version(self):
        with (
            patch.dict("os.environ", {"AGRIVISION_MODEL_VERSION": "unknown-model"}),
            self.assertLogs("ai.service.app", level="ERROR"),
            TestClient(create_app()) as client,
        ):
            self.assertEqual(client.get("/health/ready").status_code, 503)
            self.assertEqual(client.get("/health").status_code, 503)


if __name__ == "__main__":
    unittest.main()
