"""Explicit artifact-backed acceptance checks for the DINOv2-Base KD checkpoint."""

import io
import os
import re
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from ai.service.app import create_app
from ai.service.dinov2_base_kd import MODEL_VERSION
from ai.service.gsmocnn_v8 import CLASS_NAMES, OUTSIDE_INDEX

ROOT = Path(__file__).resolve().parents[3]
DEFAULT_FIXTURE_DIR = Path(__file__).resolve().parent / "fixtures" / "dinov2_base_kd_demo"
TOMATO_CLASSES = CLASS_NAMES[:OUTSIDE_INDEX]
OUTSIDE_CLASS = CLASS_NAMES[OUTSIDE_INDEX]
EXPECTED_IMAGES_PER_TOMATO_CLASS = 5
MIN_PASS_PER_TOMATO_CLASS = 3
EXPECTED_HARD_NEGATIVES = 10
MIN_PASS_HARD_NEGATIVES = 8


class Dinov2BaseKdCheckpointTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixture_dir = Path(os.getenv("AGRIVISION_SMOKE_DIR") or DEFAULT_FIXTURE_DIR)
        cls.tomato_images: dict[int, list[Path]] = {}
        for index, class_name in enumerate(TOMATO_CLASSES):
            class_dir = cls.fixture_dir / class_name
            files = sorted(class_dir.glob("*.jpg")) if class_dir.is_dir() else []
            if len(files) < EXPECTED_IMAGES_PER_TOMATO_CLASS:
                raise AssertionError(
                    f"Expected >= {EXPECTED_IMAGES_PER_TOMATO_CLASS} fixtures in {class_dir}, found {len(files)}"
                )
            cls.tomato_images[index] = files

        outside_dir = cls.fixture_dir / OUTSIDE_CLASS
        cls.hard_negative_images = sorted(outside_dir.glob("*.jpg")) if outside_dir.is_dir() else []
        if len(cls.hard_negative_images) < EXPECTED_HARD_NEGATIVES:
            raise AssertionError(
                f"Expected >= {EXPECTED_HARD_NEGATIVES} hard-negative fixtures in {outside_dir}, "
                f"found {len(cls.hard_negative_images)}"
            )

        catalog = (ROOT / "database/import_dataset_v1_4_catalog.sql").read_text(encoding="utf-8")
        cls.labels = {
            int(index): label
            for index, label in re.findall(
                r"^\((\d+), '([^']+)', '[^']+', '[^']+'\)[,;]", catalog, re.MULTILINE
            )
        }
        cls.enterClassContext(
            patch.dict(os.environ, {"AGRIVISION_MODEL_VERSION": MODEL_VERSION})
        )
        cls.app = create_app()
        cls.client = cls.enterClassContext(TestClient(cls.app))
        if cls.client.get("/health/ready").status_code != 200:
            raise AssertionError("DINOv2-Base KD artifacts failed validation or loading")
        cls.model = cls.app.state.model

    def test_loaded_model_is_eval_mode_and_matches_tomato_catalog(self):
        self.assertEqual(OUTSIDE_INDEX, 10)
        self.assertEqual(CLASS_NAMES[:10], tuple(self.labels[index] for index in range(10)))
        self.assertEqual(self.model.model_version, MODEL_VERSION)
        self.assertFalse(self.model.model.training)
        self.assertEqual(self.client.get("/health").json(), {"status": "Healthy"})

    def test_tomato_classes_meet_per_class_pass_threshold_and_http_contracts(self):
        for expected_index, class_name in enumerate(TOMATO_CLASSES):
            with self.subTest(class_name=class_name):
                correct = 0
                verified_public = False
                images = self.tomato_images[expected_index]
                for image in images:
                    data = image.read_bytes()
                    backend_response = self.client.post(
                        "/predict", files={"file": (image.name, data, "image/jpeg")}
                    )
                    if backend_response.status_code != 200:
                        continue
                    backend = backend_response.json()
                    self.assertEqual(len(backend["top_k"]), 3)
                    if (
                        backend["class_index"] == expected_index
                        and backend["class_name"] == self.labels[expected_index]
                    ):
                        correct += 1
                        if not verified_public:
                            public_response = self.client.post(
                                "/v1/predictions",
                                data={"topK": "3"},
                                files={"image": (image.name, data, "image/jpeg")},
                            )
                            self.assertEqual(public_response.status_code, 200, public_response.text)
                            public = public_response.json()
                            self.assertEqual(public["modelVersion"], MODEL_VERSION)
                            self.assertEqual(public["plant"]["label"], "Ca_chua")
                            self.assertEqual(
                                public["disease"]["label"],
                                self.labels[expected_index].split("___", 1)[1],
                            )
                            verified_public = True

                self.assertGreaterEqual(
                    correct,
                    MIN_PASS_PER_TOMATO_CLASS,
                    f"{class_name} passed {correct}/{len(images)} (need >= {MIN_PASS_PER_TOMATO_CLASS})",
                )
                self.assertTrue(verified_public)

    def test_hard_negative_fixtures_meet_rejection_threshold_on_both_endpoints(self):
        for route, field in (("/predict", "file"), ("/v1/predictions", "image")):
            with self.subTest(route=route):
                rejected = 0
                for image in self.hard_negative_images:
                    response = self.client.post(
                        route, files={field: (image.name, image.read_bytes(), "image/jpeg")}
                    )
                    if (
                        response.status_code == 422
                        and response.json().get("error", {}).get("code") == "UNSUPPORTED_SPECIES"
                    ):
                        rejected += 1
                self.assertGreaterEqual(
                    rejected,
                    MIN_PASS_HARD_NEGATIVES,
                    f"{route} rejected {rejected}/{len(self.hard_negative_images)} hard negatives "
                    f"(need >= {MIN_PASS_HARD_NEGATIVES})",
                )

    def test_png_reencoding_is_deterministic_on_repeated_requests(self):
        image = self.tomato_images[0][0]
        with Image.open(image) as decoded:
            output = io.BytesIO()
            decoded.convert("RGB").save(output, format="PNG")
        encoded = output.getvalue()
        first = self.client.post("/predict", files={"file": ("leaf.png", encoded, "image/png")})
        second = self.client.post("/predict", files={"file": ("leaf.png", encoded, "image/png")})
        self.assertEqual(first.status_code, 200, first.text)
        self.assertEqual(second.status_code, 200, second.text)
        self.assertEqual(first.json(), second.json())


if __name__ == "__main__":
    unittest.main()
