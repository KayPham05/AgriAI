"""Unit tests for training loop, evaluation pipeline, dataset validation, preprocessing, and utils."""

from __future__ import annotations

import csv
import importlib
import json
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader

from ai import train
from ai.configs import config
from ai.configs.classification_tasks import ClassificationTaskConfig
from ai.configs.plant_disease_mapping import get_plant_to_diseases
from ai.data.dataset import (
    PlantLeafDataset,
    _read_split_manifest,
    compute_class_weights,
    load_manifest_splits,
)
from ai.data.image_preprocessing import resize_with_padding
from ai.utils.label_mapping import (
    ensure_matching_label_mappings,
    normalize_checkpoint_label_mapping,
)
from ai.utils.metrics import get_confusion_matrix, get_top_confusions
from ai.utils.training import warmup_cosine_factor


class _FakeConvNeXtModel(nn.Module):
    """Minimal ConvNeXt-like module compatible with train.py and evaluate.py."""

    def __init__(self, num_classes: int = 2, constant_logits: list[float] | None = None) -> None:
        super().__init__()
        self.backbone = nn.Module()
        self.backbone.features = nn.Linear(3, 4)
        self.backbone.classifier = nn.Linear(4, num_classes)
        self._constant_logits = constant_logits
        self.frozen = False

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        pooled = x.mean(dim=(-2, -1))
        out = self.backbone.classifier(torch.relu(self.backbone.features(pooled)))
        if self._constant_logits is not None:
            fixed = torch.tensor(self._constant_logits, dtype=out.dtype, device=out.device)
            return out * 0.0 + fixed.unsqueeze(0)
        return out

    def freeze_backbone(self) -> None:
        self.frozen = True
        for p in self.backbone.features.parameters():
            p.requires_grad = False

    def unfreeze_all(self) -> None:
        self.frozen = False
        for p in self.parameters():
            p.requires_grad = True


class _TensorRecordDataset:
    def __init__(self, records: list[dict]) -> None:
        self.records = records

    def __len__(self) -> int:
        return len(self.records)

    def __getitem__(self, index: int) -> tuple[torch.Tensor, int]:
        rec = self.records[index]
        return torch.full((3, 8, 8), float(index + 1) * 0.1), int(rec["label_idx"])


def _install_fake_plotting_modules() -> dict[str, object]:
    """Build lightweight stubs for matplotlib/seaborn so CI without plotting deps works."""
    plt_mod = types.ModuleType("matplotlib.pyplot")
    ax = mock.MagicMock()
    plt_mod.subplots = mock.MagicMock(return_value=(mock.MagicMock(), (ax, ax)))
    plt_mod.figure = mock.MagicMock()
    plt_mod.title = mock.MagicMock()
    plt_mod.xlabel = mock.MagicMock()
    plt_mod.ylabel = mock.MagicMock()
    plt_mod.xticks = mock.MagicMock()
    plt_mod.yticks = mock.MagicMock()
    plt_mod.tight_layout = mock.MagicMock()
    plt_mod.savefig = mock.MagicMock(side_effect=lambda path, **_: Path(path).write_bytes(b"PNG"))
    plt_mod.close = mock.MagicMock()

    mpl_mod = types.ModuleType("matplotlib")
    mpl_mod.pyplot = plt_mod

    sns_mod = types.ModuleType("seaborn")
    sns_mod.heatmap = mock.MagicMock()
    return {"matplotlib": mpl_mod, "matplotlib.pyplot": plt_mod, "seaborn": sns_mod}


class DataAndUtilityEdgeTests(unittest.TestCase):
    def test_dataset_getitem_and_class_weight_errors(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            img_path = Path(tmp) / "leaf.png"
            Image.new("RGB", (16, 16), color=(10, 100, 10)).save(img_path)
            records = [{"resolved_image_path": img_path, "label_idx": 0}]

            ds_raw = PlantLeafDataset(records, transform=None)
            img, label = ds_raw[0]
            self.assertEqual(img.mode, "RGB")
            self.assertEqual(label, 0)

            ds_tf = PlantLeafDataset(records, transform=lambda im: im.size)
            self.assertEqual(ds_tf[0], ((16, 16), 0))

        with self.assertRaises(ValueError):
            compute_class_weights([], 0)
        with self.assertRaises(ValueError):
            compute_class_weights([{"label_idx": 5}], 2)
        with self.assertRaises(ValueError):
            compute_class_weights([{"label_idx": 0}], 2)

    def test_manifest_validation_error_branches(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            images_dir = root / "images"
            manifests_dir = root / "manifests"
            images_dir.mkdir()
            manifests_dir.mkdir()

            def write_manifest(name: str, fieldnames: list[str], rows: list[dict[str, str]]) -> Path:
                p = manifests_dir / name
                with p.open("w", encoding="utf-8", newline="") as handle:
                    writer = csv.DictWriter(handle, fieldnames=fieldnames)
                    writer.writeheader()
                    writer.writerows(rows)
                return p

            fields = ["image_path", "plant", "condition", "compound_label", "status", "group_id", "split"]
            valid_img = images_dir / "a.png"
            Image.new("RGB", (8, 8)).save(valid_img)

            # Invalid split name & missing manifest file
            with self.assertRaises(ValueError):
                _read_split_manifest(manifests_dir / "train.csv", images_dir, "bad_split")
            with self.assertRaises(FileNotFoundError):
                _read_split_manifest(manifests_dir / "missing.csv", images_dir, "train")

            # Missing required columns
            p = write_manifest("train.csv", ["image_path"], [{"image_path": "a.png"}])
            with self.assertRaises(ValueError):
                _read_split_manifest(p, images_dir, "train")

            # Invalid status
            p = write_manifest(
                "train.csv",
                fields,
                [{
                    "image_path": "a.png", "plant": "Ca_chua", "condition": "Khoe_manh",
                    "compound_label": "Ca_chua___Khoe_manh", "status": "quarantined", "group_id": "g1", "split": "train",
                }],
            )
            with self.assertRaises(ValueError):
                _read_split_manifest(p, images_dir, "train")

            # Missing plant/condition/group_id
            p = write_manifest(
                "train.csv",
                fields,
                [{
                    "image_path": "a.png", "plant": "", "condition": "Khoe_manh",
                    "compound_label": "___Khoe_manh", "status": "valid", "group_id": "g1", "split": "train",
                }],
            )
            with self.assertRaises(ValueError):
                _read_split_manifest(p, images_dir, "train")

            # Mismatched compound_label
            p = write_manifest(
                "train.csv",
                fields,
                [{
                    "image_path": "a.png", "plant": "Ca_chua", "condition": "Khoe_manh",
                    "compound_label": "Wrong___Label", "status": "valid", "group_id": "g1", "split": "train",
                }],
            )
            with self.assertRaises(ValueError):
                _read_split_manifest(p, images_dir, "train")

            # Unsafe relative path (..)
            p = write_manifest(
                "train.csv",
                fields,
                [{
                    "image_path": "../escape.png", "plant": "Ca_chua", "condition": "Khoe_manh",
                    "compound_label": "Ca_chua___Khoe_manh", "status": "valid", "group_id": "g1", "split": "train",
                }],
            )
            with self.assertRaises(ValueError):
                _read_split_manifest(p, images_dir, "train")

            # Missing image file
            p = write_manifest(
                "train.csv",
                fields,
                [{
                    "image_path": "does_not_exist.png", "plant": "Ca_chua", "condition": "Khoe_manh",
                    "compound_label": "Ca_chua___Khoe_manh", "status": "valid", "group_id": "g1", "split": "train",
                }],
            )
            with self.assertRaises(FileNotFoundError):
                _read_split_manifest(p, images_dir, "train")

            # Empty manifest
            p = write_manifest("train.csv", fields, [])
            with self.assertRaises(ValueError):
                _read_split_manifest(p, images_dir, "train")

            # load_manifest_splits errors: bad target_field, missing images dir
            with self.assertRaises(ValueError):
                load_manifest_splits(root, target_field="invalid_field")
            empty_root = root / "no_images_root"
            empty_root.mkdir()
            with self.assertRaises(FileNotFoundError):
                load_manifest_splits(empty_root)

            # Duplicate image path across splits & mismatched split labels
            img_b = images_dir / "b.png"
            img_c = images_dir / "c.png"
            Image.new("RGB", (8, 8)).save(img_b)
            Image.new("RGB", (8, 8)).save(img_c)
            write_manifest("train.csv", fields, [{
                "image_path": "a.png", "plant": "Ca_chua", "condition": "Khoe_manh",
                "compound_label": "Ca_chua___Khoe_manh", "status": "valid", "group_id": "g1", "split": "train",
            }])
            write_manifest("val.csv", fields, [{
                "image_path": "a.png", "plant": "Ca_chua", "condition": "Khoe_manh",
                "compound_label": "Ca_chua___Khoe_manh", "status": "valid", "group_id": "g2", "split": "val",
            }])
            write_manifest("test.csv", fields, [{
                "image_path": "c.png", "plant": "Ca_chua", "condition": "Khoe_manh",
                "compound_label": "Ca_chua___Khoe_manh", "status": "valid", "group_id": "g3", "split": "test",
            }])
            with self.assertRaises(ValueError):
                load_manifest_splits(root)

            write_manifest("val.csv", fields, [{
                "image_path": "b.png", "plant": "Ca_chua", "condition": "Chay_la_som",
                "compound_label": "Ca_chua___Chay_la_som", "status": "valid", "group_id": "g2", "split": "val",
            }])
            with self.assertRaises(ValueError):
                load_manifest_splits(root)

    def test_preprocessing_label_mapping_training_metrics_and_plant_mapping_edges(self) -> None:
        fake_zero_img = mock.MagicMock()
        fake_zero_img.convert.return_value = fake_zero_img
        fake_zero_img.size = (0, 10)
        with self.assertRaises(ValueError):
            resize_with_padding(fake_zero_img, target_size=64)
        with self.assertRaises(ValueError):
            resize_with_padding(Image.new("RGB", (10, 10)), target_size=0)

        with self.assertRaises(ValueError):
            normalize_checkpoint_label_mapping({}, 0)
        with self.assertRaises(ValueError):
            normalize_checkpoint_label_mapping({"abc": {}}, 1)
        with self.assertRaises(ValueError):
            normalize_checkpoint_label_mapping({"0": "not-a-dict"}, 1)
        with self.assertRaises(ValueError):
            normalize_checkpoint_label_mapping({"0": {"plant": "A"}}, 1)
        with self.assertRaises(ValueError):
            normalize_checkpoint_label_mapping(
                {"0": {"plant": "A", "disease": "B", "compound_label": "A___C"}}, 1
            )
        valid_map = normalize_checkpoint_label_mapping(
            {"0": {"plant": "A", "disease": "B", "compound_label": "A___B"}}, 1
        )
        ensure_matching_label_mappings(valid_map, valid_map)

        with self.assertRaises(ValueError):
            warmup_cosine_factor(0, total_epochs=0, warmup_epochs=0)
        with self.assertRaises(ValueError):
            warmup_cosine_factor(5, total_epochs=3, warmup_epochs=1)
        with self.assertRaises(ValueError):
            warmup_cosine_factor(0, total_epochs=3, warmup_epochs=4)
        with self.assertRaises(ValueError):
            warmup_cosine_factor(0, total_epochs=3, warmup_epochs=1, min_factor=1.5)
        self.assertEqual(warmup_cosine_factor(1, total_epochs=2, warmup_epochs=1, min_factor=0.05), 0.05)

        cm = get_confusion_matrix([0, 1], [0, 0], num_classes=None)
        self.assertEqual(cm.shape, (2, 2))
        with self.assertRaises(ValueError):
            get_top_confusions(np.zeros((2, 2), dtype=int), ["only_one"])

        with self.assertRaises(ValueError):
            get_plant_to_diseases("v99.9")


class TrainAndEvaluatePipelineTests(unittest.TestCase):
    def test_train_helpers_and_run_training_with_early_stopping(self) -> None:
        train.set_seed(42)
        records = [
            {"image_path": "a.png", "plant": "Ca_chua", "condition": "Khoe_manh", "group_id": "g1", "label_idx": 0},
            {"image_path": "b.png", "plant": "Ca_chua", "condition": "Chay_la_som", "group_id": "g2", "label_idx": 1},
            {"image_path": "c.png", "plant": "Ca_chua", "condition": "Khoe_manh", "group_id": "g3", "label_idx": 0},
        ]
        loader = DataLoader(_TensorRecordDataset(records), batch_size=1, shuffle=False)
        model = _FakeConvNeXtModel(num_classes=2)
        optimizer = train.build_optimizer(model, backbone_lr=1e-4, head_lr=1e-3, weight_decay=1e-2)
        scaler = torch.amp.GradScaler("cuda", enabled=False)
        loss, acc = train.train_one_epoch(
            model, loader, nn.CrossEntropyLoss(), optimizer, scaler, torch.device("cpu"), accumulation_steps=2
        )
        self.assertGreaterEqual(loss, 0.0)
        self.assertGreaterEqual(acc, 0.0)

        # Missing tensorboard raises RuntimeError
        with mock.patch.dict(sys.modules, {"torch.utils.tensorboard": None}):
            with self.assertRaises(RuntimeError):
                train._create_summary_writer(Path("."))

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            task = ClassificationTaskConfig(
                name="compound",
                target_field="compound_label",
                expected_num_classes=2,
                checkpoint_dir=root / "ckpt",
                output_dir=root / "out",
                tensorboard_dir=root / "tb",
                use_class_weights=False,
                label_map_path=root / "label_map.json",
            )
            idx_to_info = {
                0: {"label": "Ca_chua___Khoe_manh", "plant": "Ca_chua", "disease": "Khoe_manh"},
                1: {"label": "Ca_chua___Chay_la_som", "plant": "Ca_chua", "disease": "Chay_la_som"},
            }
            fake_writer = mock.MagicMock()

            # Class count mismatch error
            args = train.parse_args(["--task", "compound", "--epochs", "2", "--batch-size", "1", "--no-pretrained"])
            with (
                mock.patch("ai.train.get_task_config", return_value=task),
                mock.patch("ai.train.create_dataloaders", return_value=(loader, loader, loader, 99, idx_to_info)),
            ):
                with self.assertRaises(ValueError):
                    train.run_training(args)

            # Full 2-epoch run with early stopping on epoch 2 (val F1 does not improve)
            fake_mods = _install_fake_plotting_modules()
            with (
                mock.patch.dict(sys.modules, fake_mods),
                mock.patch("ai.train.get_task_config", return_value=task),
                mock.patch("ai.train.create_dataloaders", return_value=(loader, loader, loader, 2, idx_to_info)),
                mock.patch(
                    "ai.train.build_model",
                    return_value=_FakeConvNeXtModel(num_classes=2, constant_logits=[2.0, 0.0]),
                ),
                mock.patch("ai.train._create_summary_writer", return_value=fake_writer),
                mock.patch.object(config, "DEVICE", torch.device("cpu")),
                mock.patch.object(config, "USE_AMP", False),
                mock.patch.object(config, "EARLY_STOPPING_PATIENCE", 1),
            ):
                if "ai.utils.visualizer" in sys.modules:
                    importlib.reload(sys.modules["ai.utils.visualizer"])
                best_path = train.run_training(args)
                self.assertTrue(best_path.is_file())
                self.assertTrue((task.output_dir / "training_summary.json").is_file())
                self.assertTrue((task.output_dir / "training_history.png").is_file())
                fake_writer.close.assert_called_once()

                # Also exercise plot_training_history without val_f1
                from ai.utils.visualizer import plot_training_history

                plot_training_history(
                    {"train_loss": [1.0], "val_loss": [0.9], "train_acc": [0.5], "val_acc": [0.6]},
                    save_path=root / "no_f1.png",
                )
                self.assertTrue((root / "no_f1.png").is_file())

            # main() success & exception re-raise
            with mock.patch("ai.train.parse_args", return_value=args), mock.patch("ai.train.run_training"):
                train.main()
            with (
                mock.patch("ai.train.parse_args", return_value=args),
                mock.patch("ai.train.run_training", side_effect=RuntimeError("boom")),
            ):
                with self.assertRaises(RuntimeError):
                    train.main()

    def test_evaluate_task_validation_errors_and_full_outputs(self) -> None:
        fake_mods = _install_fake_plotting_modules()
        with mock.patch.dict(sys.modules, fake_mods):
            if "ai.utils.visualizer" in sys.modules:
                importlib.reload(sys.modules["ai.utils.visualizer"])
            import ai.evaluate as evaluate

            importlib.reload(evaluate)

            with tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                task = ClassificationTaskConfig(
                    name="disease",
                    target_field="condition",
                    expected_num_classes=2,
                    checkpoint_dir=root / "ckpt",
                    output_dir=root / "out",
                    tensorboard_dir=root / "tb",
                    use_class_weights=False,
                    label_map_path=root / "label_map.json",
                )
                idx_to_info = {
                    0: {"label": "Khoe_manh", "plant": "Ca_chua", "disease": "Khoe_manh"},
                    1: {"label": "Chay_la_som", "plant": "Ca_chua", "disease": "Chay_la_som"},
                }
                records = [
                    {"image_path": "a.png", "plant": "Ca_chua", "condition": "Khoe_manh", "group_id": "g1", "label_idx": 0},
                    {"image_path": "b.png", "plant": "Ca_chua", "condition": "Chay_la_som", "group_id": "g2", "label_idx": 1},
                ]
                test_loader = DataLoader(_TensorRecordDataset(records), batch_size=2, shuffle=False)
                stub_model = _FakeConvNeXtModel(num_classes=2, constant_logits=[5.0, 0.0])

                with mock.patch.object(evaluate, "get_task_config", return_value=task):
                    # Missing checkpoint
                    with self.assertRaises(FileNotFoundError):
                        evaluate.evaluate_task("disease", root / "missing.pth")

                    # Task mismatch
                    ckpt = root / "best.pth"
                    torch.save({"task": "plant", "target_field": "condition", "num_classes": 2}, ckpt)
                    with self.assertRaises(ValueError):
                        evaluate.evaluate_task("disease", ckpt)

                    # Target field mismatch
                    torch.save({"task": "disease", "target_field": "plant", "num_classes": 2}, ckpt)
                    with self.assertRaises(ValueError):
                        evaluate.evaluate_task("disease", ckpt)

                    # Num classes mismatch
                    torch.save({"task": "disease", "target_field": "condition", "num_classes": 3}, ckpt)
                    with mock.patch.object(
                        evaluate,
                        "create_dataloaders",
                        return_value=(test_loader, test_loader, test_loader, 2, idx_to_info),
                    ):
                        with self.assertRaises(ValueError):
                            evaluate.evaluate_task("disease", ckpt)

                    # Label mapping mismatch
                    torch.save(
                        {
                            "task": "disease",
                            "target_field": "condition",
                            "num_classes": 2,
                            "idx_to_info": {0: {"label": "Other"}, 1: {"label": "Chay_la_som"}},
                        },
                        ckpt,
                    )
                    with mock.patch.object(
                        evaluate,
                        "create_dataloaders",
                        return_value=(test_loader, test_loader, test_loader, 2, idx_to_info),
                    ):
                        with self.assertRaises(ValueError):
                            evaluate.evaluate_task("disease", ckpt)

                    # Valid end-to-end evaluation (1 correct + 1 misclassified sample)
                    torch.save(
                        {
                            "task": "disease",
                            "target_field": "condition",
                            "num_classes": 2,
                            "idx_to_info": idx_to_info,
                            "model_state_dict": stub_model.state_dict(),
                        },
                        ckpt,
                    )
                    with (
                        mock.patch.object(
                            evaluate,
                            "create_dataloaders",
                            return_value=(test_loader, test_loader, test_loader, 2, idx_to_info),
                        ),
                        mock.patch.object(evaluate, "build_model", return_value=stub_model),
                        mock.patch.object(config, "DEVICE", torch.device("cpu")),
                        mock.patch.object(config, "USE_AMP", False),
                    ):
                        metrics = evaluate.evaluate_task("disease", ckpt)
                        self.assertAlmostEqual(metrics["accuracy"], 0.5)
                        self.assertTrue((task.output_dir / "test_metrics.json").is_file())
                        self.assertTrue((task.output_dir / "misclassified_samples.csv").is_file())
                        self.assertTrue((task.output_dir / "test_confusion_matrix.png").is_file())

                parsed = evaluate.parse_args(["--task", "disease", "--checkpoint", str(ckpt)])
                self.assertEqual(parsed.task, "disease")
                with mock.patch.object(evaluate, "parse_args", return_value=parsed), mock.patch.object(
                    evaluate, "evaluate_task"
                ) as run_mock:
                    evaluate.main()
                    run_mock.assert_called_once_with("disease", ckpt)


if __name__ == "__main__":
    unittest.main()
