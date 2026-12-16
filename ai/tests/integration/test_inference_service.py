import asyncio
import hashlib
import io
import json
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

import anyio
import httpx
import torch
from fastapi.testclient import TestClient
from PIL import Image

from ai.configs.plant_disease_mapping import get_plant_to_diseases
from ai.service.app import create_app
from ai.service.gsmocnn_v8 import ARTIFACT_SHA256, EXPECTED_ENSEMBLE


def make_image() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (32, 32), color="green").save(buffer, format="JPEG")
    return buffer.getvalue()


def make_webp_image() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (32, 32), color="green").save(buffer, format="WEBP")
    return buffer.getvalue()


class FakePredictor:
    def predict_image(self, image_path):
        return torch.tensor([0.7379, 0.1, 0.0795, *([0.0] * 7), 0.0826])


class InferenceOverloadTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.model = FakePredictor()
        self.app = create_app(lambda **_: self.model)
        await self.enterAsyncContext(self.app.router.lifespan_context(self.app))
        self.lock = self.app.state.inference_lock
        self.client = await self.enterAsyncContext(
            httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app), base_url="http://test")
        )

    async def post(self, route="/predict"):
        field = "file" if route == "/predict" else "image"
        return await self.client.post(route, files={field: ("leaf.jpg", make_image(), "image/jpeg")})

    async def test_full_queue_rejects_other_endpoint_then_recovers(self):
        async with self.lock:
            waiting = asyncio.create_task(self.post())
            await asyncio.sleep(0)  # Let the first upload reach the held lock.
            self.assertTrue(self.app.state.waiting)
            response = await asyncio.wait_for(self.post("/v1/predictions"), 1)
            self.assertEqual(response.status_code, 503)
            self.assertEqual(response.json()["error"]["code"], "AI_BUSY")
        self.assertEqual((await waiting).status_code, 200)
        self.assertEqual((await self.post()).status_code, 200)

    async def test_expired_wait_does_not_invoke_model(self):
        with patch("ai.service.app.MAX_QUEUE_SECONDS", 0.02):
            async with self.lock:
                response = await asyncio.wait_for(self.post(), 1)
                self.assertEqual(response.status_code, 503)
        self.assertEqual((await self.post()).status_code, 200)

    async def test_disconnect_at_admission_skips_inference(self):
        with patch("fastapi.Request.is_disconnected", return_value=True), patch.object(
            self.model, "predict_image"
        ) as predict:
            await self.post()
            predict.assert_not_called()
        self.assertEqual((await self.post()).status_code, 200)

    async def test_disconnect_removes_waiter_before_lock_release(self):
        disconnected = asyncio.Event()

        async def check():
            return disconnected.is_set()

        with patch("fastapi.Request.is_disconnected", side_effect=check):
            async with self.lock:
                waiting = asyncio.create_task(self.post())
                await asyncio.sleep(0)
                disconnected.set()
                await asyncio.wait_for(waiting, 1)
                disconnected.clear()
                replacement = asyncio.create_task(self.post())
                await asyncio.sleep(0)
            self.assertEqual((await replacement).status_code, 200)

    async def check_thread_wait(self, reason):
        limiter = anyio.to_thread.current_default_thread_limiter()
        original = limiter.total_tokens
        self.addCleanup(setattr, limiter, "total_tokens", original)
        limiter.total_tokens = 1
        disconnected = asyncio.Event()
        with (
            patch.object(self.model, "predict_image", wraps=self.model.predict_image) as predict,
            patch("fastapi.Request.is_disconnected", side_effect=disconnected.is_set),
            patch("ai.service.app.MAX_QUEUE_SECONDS", 0.2 if reason == "expired" else 10),
        ):
            async with limiter:
                task = asyncio.create_task(self.post())
                async with asyncio.timeout(1):
                    while not limiter.statistics().tasks_waiting:
                        await asyncio.sleep(0)
                if reason == "cancelled":
                    task.cancel()
                elif reason == "disconnected":
                    disconnected.set()
                done, _ = await asyncio.wait([task], timeout=1)
            (result,) = await asyncio.gather(task, return_exceptions=True)
            predict.assert_not_called()
            self.assertIn(task, done)
            if reason == "cancelled":
                self.assertIsInstance(result, asyncio.CancelledError)
            else:
                self.assertEqual(result.status_code, 503)
                self.assertEqual(result.json()["error"]["code"], "AI_BUSY")
        self.assertFalse(self.lock.locked())
        self.assertEqual((await self.post()).status_code, 200)

    async def test_cancel_before_thread_starts(self):
        await self.check_thread_wait("cancelled")

    async def test_disconnect_before_thread_starts(self):
        await self.check_thread_wait("disconnected")

    async def test_deadline_before_thread_starts(self):
        await self.check_thread_wait("expired")

    async def test_pending_cancellation_at_admission_skips_model(self):
        async def cancel_at_admission():
            # AnyIO calls back on a separate task. Cancel the owner just before
            # admission returns, without yielding to its CancelledError handler.
            if asyncio.current_task() is not owner:
                owner.cancel()
            return False

        with (
            patch("fastapi.Request.is_disconnected", side_effect=cancel_at_admission),
            patch.object(self.model, "predict_image", wraps=self.model.predict_image) as predict,
        ):
            owner = asyncio.create_task(self.post())
            with self.assertRaises(asyncio.CancelledError):
                await asyncio.wait_for(owner, 2)
            predict.assert_not_called()
        self.assertFalse(self.lock.locked())
        self.assertFalse(self.app.state.waiting)
        self.assertEqual((await self.post()).status_code, 200)

    async def test_cancellation_survives_model_failure(self):
        entered = asyncio.Event()
        release = threading.Event()
        loop = asyncio.get_running_loop()

        def fail(path):
            loop.call_soon_threadsafe(entered.set)
            release.wait(3)
            raise RuntimeError("model failed after cancellation")

        with patch.object(self.model, "predict_image", side_effect=fail), self.assertLogs("ai.service.app", "ERROR"):
            task = asyncio.create_task(self.post())
            try:
                await asyncio.wait_for(entered.wait(), 2)
                task.cancel()
                await asyncio.sleep(0)
            finally:
                release.set()
            with self.assertRaises(asyncio.CancelledError):
                await task
        self.assertFalse(self.lock.locked())
        self.assertEqual((await self.post()).status_code, 200)

    async def test_cancelled_request_keeps_lock_and_image_until_thread_finishes(self):
        entered = asyncio.Event()
        release = threading.Event()
        loop = asyncio.get_running_loop()
        paths = []

        def block(path):
            paths.append(path)
            loop.call_soon_threadsafe(entered.set)
            release.wait(5)
            return FakePredictor().predict_image(path)

        self.model.predict_image = block
        running = asyncio.create_task(self.post())
        try:
            await asyncio.wait_for(entered.wait(), 2)
            for _ in range(2):
                running.cancel()
                await asyncio.sleep(0)
                await asyncio.sleep(0)
            self.assertFalse(running.done())
            self.assertTrue(self.lock.locked())
            self.assertTrue(paths[0].exists())
        finally:
            release.set()
        with self.assertRaises(asyncio.CancelledError):
            await running
        self.assertEqual((await self.post()).status_code, 200)
        self.assertTrue(all(not path.exists() for path in paths))


class InferenceServiceTests(unittest.TestCase):
    def test_webp_upload_is_decoded_and_reaches_inference(self):
        with TestClient(create_app(lambda **_kwargs: FakePredictor())) as client:
            response = client.post(
                "/predict", files={"file": ("leaf.webp", make_webp_image(), "image/webp")}
            )
        self.assertEqual(response.status_code, 200, response.text)

    def test_upload_at_byte_limit_is_accepted_but_one_more_byte_is_rejected(self):
        image = make_image()
        at_limit = image + b"\0" * (15 * 1024 * 1024 - len(image))
        with TestClient(create_app(lambda **_kwargs: FakePredictor())) as client:
            accepted = client.post("/predict", files={"file": ("boundary.jpg", at_limit, "image/jpeg")})
            rejected = client.post("/predict", files={"file": ("boundary.jpg", at_limit + b"\0", "image/jpeg")})
        self.assertEqual(accepted.status_code, 200, accepted.text)
        self.assertEqual(accepted.json()["class_name"], "Ca_chua___Chay_la_som")
        self.assertEqual(rejected.status_code, 413)
        self.assertEqual(rejected.json()["error"]["code"], "IMAGE_TOO_LARGE")

    def test_pixel_limit_rejects_decodable_image_before_inference(self):
        class MustNotPredict:
            def predict_image(self, *_args, **_kwargs):
                raise AssertionError("Oversized image reached inference")

        with patch("ai.service.app.MAX_IMAGE_PIXELS", 100):
            with TestClient(create_app(lambda **_kwargs: MustNotPredict())) as client:
                response = client.post("/predict", files={"file": ("large.jpg", make_image(), "image/jpeg")})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["error"]["code"], "INVALID_IMAGE")

    def test_inference_failure_removes_temporary_image_and_keeps_service_ready(self):
        paths = []
        existed_during_inference = []

        class FailingModel:
            def predict_image(self, path):
                paths.append(Path(path))
                existed_during_inference.append(Path(path).is_file())
                raise RuntimeError("private checkpoint detail")

        with TestClient(create_app(lambda **_kwargs: FailingModel())) as client:
            response = client.post("/predict", files={"file": ("leaf.jpg", make_image(), "image/jpeg")})
            self.assertEqual(client.get("/health/ready").status_code, 200)
        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.json()["error"]["code"], "INFERENCE_FAILED")
        self.assertNotIn("private checkpoint detail", response.text)
        self.assertEqual(len(paths), 1)
        self.assertEqual(existed_during_inference, [True])
        self.assertFalse(paths[0].exists())

    def test_both_apis_reject_outside_winner_before_filtering_tomato_classes(self):
        class OutsideWinner:
            def predict_image(self, image_path):
                return torch.tensor([0.4, *([0.0] * 9), 0.6])

        with TestClient(create_app(lambda **_kwargs: OutsideWinner())) as client:
            for route, field in (("/predict", "file"), ("/v1/predictions", "image")):
                with self.subTest(route=route):
                    response = client.post(
                        route, files={field: ("leaf.jpg", make_image(), "image/jpeg")}
                    )
                    self.assertEqual(response.status_code, 422, response.text)
                    self.assertEqual(response.json()["error"]["code"], "UNSUPPORTED_SPECIES")

    def test_both_apis_exclude_outside_runner_up_without_changing_confidence(self):
        class OutsideRunnerUp:
            def predict_image(self, image_path):
                return torch.tensor([0.41, 0.1, 0.09, 0.05, *([0.0] * 6), 0.35])

        with TestClient(create_app(lambda **_kwargs: OutsideRunnerUp())) as client:
            backend = client.post(
                "/predict", files={"file": ("leaf.jpg", make_image(), "image/jpeg")}
            )
            versioned = client.post(
                "/v1/predictions",
                files={"image": ("leaf.jpg", make_image(), "image/jpeg")},
                data={"topK": "4"},
            )
        self.assertEqual(backend.status_code, 200, backend.text)
        self.assertEqual(versioned.status_code, 200, versioned.text)
        body = backend.json()
        self.assertEqual([item["class_index"] for item in body["top_k"]], [0, 1, 2])
        self.assertEqual(body["confidence"], 0.41)
        self.assertEqual(len(body["plant_predictions"]), 1)
        self.assertEqual(body["plant_predictions"][0]["diseases"], body["top_k"])
        self.assertEqual(body["plant_predictions"][0]["confidence"], 0.65)
        public = versioned.json()
        self.assertEqual(public["plant"], {"label": "Ca_chua", "confidence": 65.0})
        self.assertEqual(public["disease"], {"label": "Chay_la_som", "confidence": 41.0})
        self.assertEqual(len(public["topPlantPredictions"]), 1)
        self.assertEqual(len(public["topDiseasePredictions"]), 4)
        self.assertEqual(public["topPlantPredictions"][0]["diseases"], public["topDiseasePredictions"])

    def test_backend_contract_uses_compound_label_and_unit_confidence(self):
        labels = sorted(
            f"{plant}___{disease}"
            for plant, diseases in get_plant_to_diseases("v1.4").items()
            for disease in diseases
        )
        expected_label = "Ca_chua___Chay_la_som"
        self.assertEqual(len(labels), 59)

        with TestClient(create_app(lambda **_kwargs: FakePredictor())) as client:
            self.assertEqual(client.get("/health").status_code, 200)
            response = client.post(
                "/predict",
                files={"file": ("leaf.jpg", make_image(), "application/octet-stream")},
            )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["class_index"], labels.index(expected_label))
        self.assertEqual(body["class_name"], expected_label)
        self.assertEqual(body["confidence"], 0.7379)
        self.assertEqual(len(body["top_k"]), 3)
        self.assertEqual(body["plant_predictions"][0]["confidence"], 0.9174)

    def test_backend_health_and_predict_require_loaded_model(self):
        def load_model(**_kwargs):
            raise FileNotFoundError("private checkpoint path")

        with TestClient(create_app(load_model)) as client:
            self.assertEqual(client.get("/health").status_code, 503)
            response = client.post(
                "/predict",
                files={"file": ("leaf.jpg", make_image(), "image/jpeg")},
            )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["error"]["code"], "MODEL_UNAVAILABLE")

    def test_backend_contract_rejects_invalid_probability_vector(self):
        class InvalidVector:
            def predict_image(self, image_path):
                return torch.full((11,), float("nan"))

        with TestClient(create_app(lambda **_kwargs: InvalidVector())) as client:
            response = client.post(
                "/predict", files={"file": ("leaf.jpg", make_image(), "image/jpeg")}
            )

        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.json()["error"]["code"], "INFERENCE_FAILED")

    def test_loads_model_once_and_returns_prediction(self):
        load_count = 0

        def load_model(**_kwargs):
            nonlocal load_count
            load_count += 1
            return FakePredictor()

        with TestClient(create_app(load_model)) as client:
            self.assertEqual(client.get("/health/live").status_code, 200)
            self.assertEqual(client.get("/health/ready").status_code, 200)
            response = client.post(
                "/v1/predictions",
                data={"topK": "1"},
                files={"image": ("leaf.jpg", make_image(), "image/jpeg")},
            )
            self.assertEqual(load_count, 1)

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["plant"], {"label": "Ca_chua", "confidence": 91.74})
        self.assertEqual(body["disease"], {"label": "Chay_la_som", "confidence": 73.79})
        self.assertEqual(body["topPlantPredictions"][0]["label"], "Ca_chua")
        self.assertEqual(body["topDiseasePredictions"], [{"label": "Chay_la_som", "confidence": 73.79}])
        self.assertGreaterEqual(body["processingTimeMs"], 0)

    def test_unavailable_model_reports_not_ready(self):
        def load_model(**_kwargs):
            raise FileNotFoundError("private checkpoint path")

        with TestClient(create_app(load_model)) as client:
            self.assertEqual(client.get("/health/live").status_code, 200)
            self.assertEqual(client.get("/health/ready").status_code, 503)
            response = client.post(
                "/v1/predictions",
                files={"image": ("leaf.jpg", make_image(), "image/jpeg")},
            )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["error"]["code"], "MODEL_UNAVAILABLE")
        self.assertNotIn("private checkpoint path", response.text)

    def test_missing_or_corrupt_second_checkpoint_keeps_default_factory_not_ready(self):
        manifest = json.dumps(EXPECTED_ENSEMBLE).encode("utf-8")
        first_checkpoint = b"valid first checkpoint fixture"
        first_state = {"model_state": {"weight": torch.ones(1)}}
        checksums = {
            "ensemble.json": hashlib.sha256(manifest).hexdigest(),
            "gsmo.pth": hashlib.sha256(first_checkpoint).hexdigest(),
        }

        for second_checkpoint in (None, b"invalid second checkpoint fixture"):
            with self.subTest(second_checkpoint=second_checkpoint), tempfile.TemporaryDirectory() as directory:
                artifact_dir = Path(directory)
                (artifact_dir / "ensemble.json").write_bytes(manifest)
                (artifact_dir / "gsmo.pth").write_bytes(first_checkpoint)
                if second_checkpoint is not None:
                    (artifact_dir / "pmjdm_inspired.pth").write_bytes(second_checkpoint)

                with (
                    patch.dict(
                        "os.environ",
                        {
                            "AGRIVISION_MODEL_VERSION": "gsmocnn-v8",
                            "AGRIVISION_GSMOCNN_V8_DIR": directory,
                        },
                    ),
                    patch.dict(ARTIFACT_SHA256, checksums),
                    patch("ai.service.gsmocnn_v8.GsmoV8Net") as first_model,
                    patch("ai.service.gsmocnn_v8.PmjdmV8Net"),
                    patch("ai.service.gsmocnn_v8.torch.load", return_value=first_state) as load,
                    self.assertLogs("ai.service.app", level="ERROR"),
                    TestClient(create_app()) as client,
                ):
                    self.assertEqual(client.get("/health/live").status_code, 200)
                    for route in ("/health", "/health/ready"):
                        response = client.get(route)
                        self.assertEqual(response.status_code, 503)
                        self.assertEqual(response.json()["error"]["code"], "MODEL_UNAVAILABLE")
                    first_model.return_value.load_state_dict.assert_called_once_with(
                        first_state["model_state"], strict=True
                    )
                    load.assert_called_once()
                    self.assertEqual(load.call_args.kwargs, {"map_location": "cpu", "weights_only": True})

    def test_rejects_non_image_and_oversized_upload(self):
        with TestClient(create_app(lambda **_kwargs: FakePredictor())) as client:
            invalid = client.post(
                "/v1/predictions",
                files={"image": ("leaf.jpg", b"not an image", "image/jpeg")},
            )
            oversized = client.post(
                "/v1/predictions",
                files={"image": ("leaf.jpg", b"x" * (15 * 1024 * 1024 + 1), "image/jpeg")},
            )

        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(invalid.json()["error"]["code"], "INVALID_IMAGE")
        self.assertEqual(oversized.status_code, 413)
        self.assertEqual(oversized.json()["error"]["code"], "IMAGE_TOO_LARGE")

    def test_removes_temporary_image_after_prediction(self):
        image_path = None
        image_existed_during_prediction = False

        class TrackingPredictor(FakePredictor):
            def predict_image(self, path):
                nonlocal image_path, image_existed_during_prediction
                image_path = Path(path)
                image_existed_during_prediction = image_path.is_file()
                return super().predict_image(path)

        with TestClient(create_app(lambda **_kwargs: TrackingPredictor())) as client:
            response = client.post(
                "/v1/predictions",
                files={"image": ("leaf.jpg", make_image(), "image/jpeg")},
            )

        self.assertEqual(response.status_code, 200)
        self.assertIsNotNone(image_path)
        self.assertTrue(image_existed_during_prediction)
        self.assertFalse(image_path.exists())

    def test_hides_internal_inference_error(self):
        class BrokenPredictor:
            def predict_image(self, _path):
                raise RuntimeError("private model detail")

        with TestClient(create_app(lambda **_kwargs: BrokenPredictor())) as client:
            response = client.post(
                "/v1/predictions",
                files={"image": ("leaf.jpg", make_image(), "image/jpeg")},
            )

        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.json()["error"]["code"], "INFERENCE_FAILED")
        self.assertNotIn("private model detail", response.text)

    def test_invalid_topk_has_stable_error_shape(self):
        with TestClient(create_app(lambda **_kwargs: FakePredictor())) as client:
            for top_k in ("-1", "0", "6", "not-a-number"):
                with self.subTest(top_k=top_k):
                    response = client.post(
                        "/v1/predictions",
                        data={"topK": top_k},
                        files={"image": ("leaf.jpg", make_image(), "image/jpeg")},
                    )
                    self.assertEqual(response.status_code, 422)
                    self.assertEqual(response.json()["error"]["code"], "VALIDATION_ERROR")


if __name__ == "__main__":
    unittest.main()
