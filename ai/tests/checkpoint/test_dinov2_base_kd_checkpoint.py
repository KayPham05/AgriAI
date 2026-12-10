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
DEFAULT_FIXTURE_DIR = Path(__file__).resolve().parent / "fixtures" / "gsmocnn_v8_demo"
TOMATO_FIXTURES = {
    "ca_chua_chay_la_som.jpg": 0,
    "ca_chua_dom_la_septoria.jpg": 1,
    "ca_chua_dom_muc_tieu.jpg": 2,
    "ca_chua_dom_vi_khuan.jpg": 3,
    "ca_chua_khoe_manh.jpg": 4,
    "ca_chua_moc_la.jpg": 5,
    "ca_chua_moc_suong.jpg": 6,
    "ca_chua_nhen_do.jpg": 7,
    "ca_chua_virus_kham_la.jpg": 8,
    "ca_chua_virus_xoan_vang_la.jpg": 9,
}
OUT_OF_SCOPE_FIXTURES = ("la_lua.jpg", "la_xoai.jpg")


class Dinov2BaseKdCheckpointTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture_dir = Path(os.getenv("AGRIVISION_GSMOCNN_V8_SMOKE_DIR") or DEFAULT_FIXTURE_DIR)
        all_names = (*TOMATO_FIXTURES.keys(), *OUT_OF_SCOPE_FIXTURES)
        cls.images = {name: fixture_dir / name for name in all_names}
        for image in cls.images.values():
            if not image.is_file():
                raise AssertionError(f"Missing smoke fixture: {image.name}")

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

    def test_tomato_fixtures_classify_correctly_on_both_endpoints(self):
        for name, expected_index in TOMATO_FIXTURES.items():
            with self.subTest(fixture=name):
                image = self.images[name]
                scores = self.model.predict_image(image)
                self.assertEqual(scores.shape, (11,))
                self.assertAlmostEqual(scores.sum().item(), 1.0, places=5)
                self.assertEqual(scores.argmax().item(), expected_index)

                data = image.read_bytes()
                backend_response = self.client.post(
                    "/predict", files={"file": (name, data, "image/jpeg")}
                )
                self.assertEqual(backend_response.status_code, 200, backend_response.text)
                backend = backend_response.json()
                self.assertEqual(backend["class_index"], expected_index)
                self.assertEqual(backend["class_name"], self.labels[expected_index])
                self.assertEqual(len(backend["top_k"]), 3)

                public_response = self.client.post(
                    "/v1/predictions",
                    data={"topK": "3"},
                    files={"image": (name, data, "image/jpeg")},
                )
                self.assertEqual(public_response.status_code, 200, public_response.text)
                public = public_response.json()
                self.assertEqual(public["modelVersion"], MODEL_VERSION)
                self.assertEqual(public["plant"]["label"], "Ca_chua")
                self.assertEqual(
                    public["disease"]["label"], self.labels[expected_index].split("___", 1)[1]
                )

    def test_out_of_scope_fixtures_are_rejected_with_422(self):
        for name in OUT_OF_SCOPE_FIXTURES:
            image = self.images[name]
            scores = self.model.predict_image(image)
            self.assertEqual(scores.argmax().item(), OUTSIDE_INDEX)
            for route, field in (("/predict", "file"), ("/v1/predictions", "image")):
                with self.subTest(fixture=name, route=route):
                    response = self.client.post(
                        route, files={field: (name, image.read_bytes(), "image/jpeg")}
                    )
                    self.assertEqual(response.status_code, 422, response.text)
                    self.assertEqual(response.json()["error"]["code"], "UNSUPPORTED_SPECIES")

    def test_png_reencoding_is_deterministic_on_repeated_requests(self):
        image = self.images["ca_chua_chay_la_som.jpg"]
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
