"""Explicit artifact-backed parity checks using the local GSMOCNN v8 demo set."""

import io
import os
import re
import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from ai.service.app import create_app
from ai.service.gsmocnn_v8 import CLASS_NAMES, OUTSIDE_INDEX

ROOT = Path(__file__).resolve().parents[3]
REFERENCE_TOP_THREE = {
    "ca_chua_chay_la.jpg": ((0, 0.693585), (10, 0.261890), (6, 0.014143)),
    "ca_chua_khoe_manh.jpg": ((4, 0.607182), (8, 0.302041), (9, 0.030047)),
    "la_lua.jpg": ((10, 0.999635), (0, 0.000058), (1, 0.000048)),
    "la_xoai.jpg": ((10, 0.999881), (0, 0.000023), (2, 0.000016)),
}


class RealCheckpointTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture_dir = os.getenv("AGRIVISION_GSMOCNN_V8_SMOKE_DIR")
        if not fixture_dir:
            raise AssertionError("Set AGRIVISION_GSMOCNN_V8_SMOKE_DIR to the AGRI-200 demo directory")
        cls.images = {name: Path(fixture_dir) / name for name in REFERENCE_TOP_THREE}
        for image in cls.images.values():
            if not image.is_file():
                raise AssertionError(f"Missing GSMOCNN v8 smoke fixture: {image.name}")

        catalog = (ROOT / "database/import_dataset_v1_4_catalog.sql").read_text(encoding="utf-8")
        cls.labels = {
            int(index): label for index, label in re.findall(
                r"^\((\d+), '([^']+)', '[^']+', '[^']+'\)[,;]", catalog, re.MULTILINE
            )
        }
        cls.app = create_app()
        cls.client = cls.enterClassContext(TestClient(cls.app))
        if cls.client.get("/health/ready").status_code != 200:
            raise AssertionError("GSMOCNN v8 artifacts failed validation or loading")
        cls.model = cls.app.state.model

    def test_loaded_models_match_the_tomato_catalog_and_use_eval_mode(self):
        self.assertEqual(len(self.labels), 59)
        self.assertEqual(OUTSIDE_INDEX, 10)
        self.assertEqual(CLASS_NAMES[:10], tuple(self.labels[index] for index in range(10)))
        self.assertEqual(CLASS_NAMES[10], "Khong_phai_ca_chua___Khong_phai_ca_chua")
        self.assertEqual(self.labels[10], "Ca_phe___Dom_chay_phoma")
        self.assertFalse(self.model.gsmo.training)
        self.assertFalse(self.model.pmjdm.training)
        self.assertEqual(self.client.get("/health").json(), {"status": "Healthy"})

    def assert_reference(self, image):
        scores = self.model.predict_image(image)
        self.assertEqual(scores.shape, (11,))
        self.assertAlmostEqual(scores.sum().item(), 1.0, places=6)
        expected = REFERENCE_TOP_THREE[image.name]
        self.assertEqual(scores.topk(3).indices.tolist(), [index for index, _ in expected])
        for index, probability in expected:
            self.assertAlmostEqual(scores[index].item(), probability, delta=1e-5)
        return scores

    def test_tomato_jpegs_match_reference_and_both_http_contracts(self):
        for name in ("ca_chua_chay_la.jpg", "ca_chua_khoe_manh.jpg"):
            with self.subTest(fixture=name):
                image = self.images[name]
                scores = self.assert_reference(image)[:10]
                data = image.read_bytes()
                backend_response = self.client.post(
                    "/predict", files={"file": (name, data, "image/jpeg")}
                )
                self.assertEqual(backend_response.status_code, 200, backend_response.text)
                backend = backend_response.json()
                expected_items = [
                    {
                        "class_index": index,
                        "class_name": self.labels[index],
                        "confidence": round(scores[index].item(), 6),
                    }
                    for index in scores.topk(3).indices.tolist()
                ]
                self.assertEqual(backend["top_k"], expected_items)
                for key, value in expected_items[0].items():
                    self.assertEqual(backend[key], value)
                self.assertEqual(backend["plant_predictions"], [{
                    "plant": "Ca_chua",
                    "confidence": round(scores.sum().item(), 6),
                    "diseases": expected_items,
                }])

                for top_k in (1, 3, 5):
                    with self.subTest(top_k=top_k):
                        response = self.client.post(
                            "/v1/predictions", data={"topK": str(top_k)},
                            files={"image": (name, data, "image/jpeg")},
                        )
                        self.assertEqual(response.status_code, 200, response.text)
                        result = response.json()
                        plant = {"label": "Ca_chua", "confidence": round(scores.sum().item() * 100, 2)}
                        expected_diseases = [
                            {
                                "label": self.labels[index].split("___", 1)[1],
                                "confidence": round(scores[index].item() * 100, 2),
                            }
                            for index in scores.topk(top_k).indices.tolist()
                        ]
                        self.assertEqual(result["modelVersion"], "gsmocnn-v8")
                        self.assertEqual(result["plant"], plant)
                        self.assertEqual(result["disease"], expected_diseases[0])
                        self.assertEqual(result["topDiseasePredictions"], expected_diseases)
                        self.assertEqual(result["topPlantPredictions"], [{
                            **plant,
                            "diseases": expected_diseases,
                        }])

    def test_tomato_png_matches_jpeg_and_is_stable_on_repeated_requests(self):
        image = self.images["ca_chua_chay_la.jpg"]
        with Image.open(image) as decoded:
            output = io.BytesIO()
            decoded.convert("RGB").save(output, format="PNG")
        encoded_image = output.getvalue()
        jpeg = self.client.post("/predict", files={"file": (image.name, image.read_bytes(), "image/jpeg")})
        self.assertEqual(jpeg.status_code, 200, jpeg.text)
        for _ in range(2):
            response = self.client.post("/predict", files={"file": ("leaf.png", encoded_image, "image/png")})
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json(), jpeg.json())

    def test_rice_and_mango_match_reference_and_are_rejected_by_both_endpoints(self):
        for name in ("la_lua.jpg", "la_xoai.jpg"):
            image = self.images[name]
            self.assert_reference(image)
            for route, field in (("/predict", "file"), ("/v1/predictions", "image")):
                with self.subTest(fixture=name, route=route):
                    response = self.client.post(
                        route, files={field: (name, image.read_bytes(), "image/jpeg")}
                    )
                    self.assertEqual(response.status_code, 422, response.text)
                    self.assertEqual(set(response.json()), {"error"})
                    self.assertEqual(response.json()["error"]["code"], "UNSUPPORTED_SPECIES")

    def test_invalid_uploads_are_rejected_with_real_model_ready(self):
        for route, field in (("/predict", "file"), ("/v1/predictions", "image")):
            for data, mime, status, code in (
                (b"not an image", "image/jpeg", 400, "INVALID_IMAGE"),
                (b"<svg></svg>", "image/svg+xml", 415, "UNSUPPORTED_IMAGE"),
                (b"x" * (15 * 1024 * 1024 + 1), "image/png", 413, "IMAGE_TOO_LARGE"),
            ):
                with self.subTest(route=route, code=code):
                    response = self.client.post(route, files={field: ("invalid.png", data, mime)})
                    self.assertEqual(response.status_code, status)
                    self.assertEqual(response.json()["error"]["code"], code)
                    self.assertNotIn("Traceback", response.text)
        self.assertEqual(self.client.get("/health/ready").status_code, 200)


if __name__ == "__main__":
    unittest.main()
