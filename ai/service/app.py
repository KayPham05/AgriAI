"""Internal HTTP API for tomato disease inference (DINOv2-Base KD default, GSMOCNN v8 rollback)."""

import asyncio
import io
import logging
import os
import tempfile
from contextlib import asynccontextmanager
from pathlib import Path
from time import perf_counter
from typing import Callable
from uuid import uuid4

from anyio import from_thread
from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from PIL import Image, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from ai.service.dinov2_base_kd import (
    DEFAULT_ARTIFACT_DIR as DINOV2_DEFAULT_ARTIFACT_DIR,
    MODEL_VERSION as DINOV2_MODEL_VERSION,
    Dinov2BaseKdPredictor,
)
from ai.service.gsmocnn_v8 import (
    DEFAULT_ARTIFACT_DIR as GSMOCNN_DEFAULT_ARTIFACT_DIR,
    MODEL_VERSION as GSMOCNN_MODEL_VERSION,
    TOMATO,
    GsmocnnV8Predictor,
    TomatoPrediction,
    rank_tomato_predictions,
)
from ai.service.schemas import (
    BackendPlantPrediction,
    BackendPredictionItem,
    BackendPredictionResponse,
    LabelScore,
    PlantPredictionScore,
    PredictionErrorResponse,
    PredictionResponse,
)

LOGGER = logging.getLogger(__name__)
TIMING_LOG = logging.getLogger("uvicorn.error.inference")
MAX_QUEUE_SECONDS = 10.0
MAX_IMAGE_BYTES = 15 * 1024 * 1024
MAX_IMAGE_PIXELS = 20_000_000
DEFAULT_MODEL_VERSION = DINOV2_MODEL_VERSION


def load_configured_predictor() -> Dinov2BaseKdPredictor | GsmocnnV8Predictor:
    model_version = os.getenv("AGRIVISION_MODEL_VERSION", DEFAULT_MODEL_VERSION).strip().lower()
    if model_version == DINOV2_MODEL_VERSION:
        artifact_dir = Path(
            os.getenv("AGRIVISION_DINOV2_BASE_KD_DIR", str(DINOV2_DEFAULT_ARTIFACT_DIR))
        )
        return Dinov2BaseKdPredictor(artifact_dir=artifact_dir)
    if model_version == GSMOCNN_MODEL_VERSION:
        artifact_dir = Path(
            os.getenv("AGRIVISION_GSMOCNN_V8_DIR", str(GSMOCNN_DEFAULT_ARTIFACT_DIR))
        )
        return GsmocnnV8Predictor(artifact_dir=artifact_dir)
    raise ValueError(
        f"Unsupported AGRIVISION_MODEL_VERSION: {model_version!r}. "
        f"Expected {DINOV2_MODEL_VERSION!r} or {GSMOCNN_MODEL_VERSION!r}."
    )


def error_response(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code, "message": message}},
    )


def validate_image(data: bytes) -> bool:
    try:
        with Image.open(io.BytesIO(data)) as image:
            if image.format not in {"JPEG", "PNG", "WEBP"}:
                return False
            if image.width * image.height > MAX_IMAGE_PIXELS:
                return False
            image.load()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        return False
    return True


def create_app(
    model_factory: Callable[..., object] | None = None,
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.model = None
        app.state.inference_lock = asyncio.Lock()
        app.state.waiting = False
        try:
            if model_factory is None:
                app.state.model = await run_in_threadpool(load_configured_predictor)
            else:
                app.state.model = await run_in_threadpool(
                    model_factory,
                    artifact_dir=Path(
                        os.getenv("AGRIVISION_DINOV2_BASE_KD_DIR", str(DINOV2_DEFAULT_ARTIFACT_DIR))
                    ),
                )
        except Exception:
            LOGGER.exception("Could not load inference checkpoints")
        yield
        app.state.model = None

    app = FastAPI(title="AgriVision AI Inference", lifespan=lifespan)

    async def predict_locked(request: Request, image_path: Path, started: float):
        owner = asyncio.current_task()
        deadline = started + MAX_QUEUE_SECONDS
        inference_start = None
        cancelled = False
        stopped = None

        async def check_wait() -> None:
            nonlocal stopped
            disconnected = await request.is_disconnected()
            if inference_start is None:
                if disconnected:
                    stopped = "disconnected"
                elif perf_counter() >= deadline:
                    stopped = "expired"

        async def admit() -> bool:
            nonlocal inference_start, cancelled
            await check_wait()
            # The owner may not have resumed to catch CancelledError yet.
            if owner is not None and owner.cancelling():
                cancelled = True
            if cancelled or stopped:
                return False
            inference_start = perf_counter()
            return True

        def predict():
            if from_thread.run(admit):
                return app.state.model.predict_image(image_path)

        worker = asyncio.create_task(run_in_threadpool(predict))
        while not worker.done():
            try:
                # asyncio.wait leaves native inference running on caller cancellation.
                timeout = None if inference_start is not None else max(0, min(0.1, deadline - perf_counter()))
                await asyncio.wait({worker}, timeout=timeout)
                if inference_start is None and not worker.done():
                    await check_wait()
            except asyncio.CancelledError:
                cancelled = True
            if inference_start is None and (cancelled or stopped):
                worker.cancel()

        if cancelled:
            if not worker.cancelled() and (error := worker.exception()) is not None:
                LOGGER.error("Inference failed after cancellation", exc_info=error)
            raise asyncio.CancelledError
        if stopped:
            return None, stopped
        probabilities = worker.result()
        TIMING_LOG.info(
            "prediction outcome=completed queue_wait_ms=%.1f inference_ms=%.1f waiting=%d",
            (inference_start - started) * 1000,
            (perf_counter() - inference_start) * 1000,
            app.state.waiting,
        )
        return probabilities, None

    async def run_prediction(
        request: Request, image: UploadFile, top_k: int, *, allow_untyped_image: bool = False
    ) -> tuple[TomatoPrediction, float] | JSONResponse:
        if app.state.model is None:
            return error_response(503, "MODEL_UNAVAILABLE", "Model is not ready")
        allowed_types = {"image/jpeg", "image/png", "image/webp"}
        if allow_untyped_image:
            allowed_types.update({"application/octet-stream", None})
        if image.content_type not in allowed_types:
            return error_response(415, "UNSUPPORTED_IMAGE", "Use a JPEG, PNG, or WEBP image")

        data = await image.read(MAX_IMAGE_BYTES + 1)
        await image.close()
        if len(data) > MAX_IMAGE_BYTES:
            return error_response(413, "IMAGE_TOO_LARGE", "Image exceeds 15 MB")
        if not validate_image(data):
            return error_response(400, "INVALID_IMAGE", "Image is invalid or too large")

        started = perf_counter()
        lock = app.state.inference_lock

        def busy(reason: str) -> JSONResponse:
            TIMING_LOG.info("prediction outcome=%s queue_wait_ms=%.1f", reason, (perf_counter() - started) * 1000)
            return error_response(503, "AI_BUSY", "Prediction service is busy. Please try again later.")

        # One waiter per process. No await between checking and reserving the slot.
        if app.state.waiting:
            return busy("full")
        app.state.waiting = True
        try:
            while True:
                remaining = MAX_QUEUE_SECONDS - (perf_counter() - started)
                if remaining <= 0:
                    return busy("expired")
                try:
                    async with asyncio.timeout(min(remaining, 0.1)):
                        await lock.acquire()
                    break
                except TimeoutError:
                    if await request.is_disconnected():
                        return busy("disconnected")
        finally:
            app.state.waiting = False

        try:
            if await request.is_disconnected():
                return busy("disconnected")
            if perf_counter() - started >= MAX_QUEUE_SECONDS:
                return busy("expired")
            with tempfile.NamedTemporaryFile(suffix=".img", delete_on_close=False) as temporary:
                temporary.write(data)
                temporary.close()
                probabilities, stopped = await predict_locked(request, Path(temporary.name), started)
                if stopped:
                    return busy(stopped)
            result = rank_tomato_predictions(probabilities, top_k)
            if result is None:
                return error_response(422, "UNSUPPORTED_SPECIES", "Only tomato leaves are supported")
            return result, round((perf_counter() - started) * 1000, 2)
        except Exception:
            LOGGER.exception("Inference failed")
            return error_response(500, "INFERENCE_FAILED", "Prediction failed")
        finally:
            lock.release()

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request: Request, _error: RequestValidationError):
        return error_response(422, "VALIDATION_ERROR", "Invalid request fields")

    @app.get("/health/live")
    def live() -> dict[str, str]:
        return {"status": "alive"}

    @app.get("/health/ready")
    def ready():
        if app.state.model is None:
            return error_response(503, "MODEL_UNAVAILABLE", "Model is not ready")
        return {"status": "ready"}

    @app.get("/health")
    def backend_health():
        if app.state.model is None:
            return error_response(503, "MODEL_UNAVAILABLE", "Model is not ready")
        return {"status": "Healthy"}

    @app.post(
        "/predict",
        response_model=BackendPredictionResponse,
        responses={422: {"model": PredictionErrorResponse, "description": "Invalid fields or unsupported species"}},
    )
    async def backend_predict(request: Request, file: UploadFile = File(...)):
        prediction = await run_prediction(request, file, top_k=3, allow_untyped_image=True)
        if isinstance(prediction, JSONResponse):
            return prediction

        result, _ = prediction
        top_k = [
            BackendPredictionItem(
                class_index=item.class_index,
                class_name=item.class_name,
                confidence=round(item.confidence, 6),
            )
            for item in result.diseases
        ]
        return BackendPredictionResponse(
            **top_k[0].model_dump(),
            top_k=top_k,
            plant_predictions=[
                BackendPlantPrediction(
                    plant=TOMATO,
                    confidence=round(result.plant_confidence, 6),
                    diseases=top_k,
                )
            ],
        )

    @app.post(
        "/v1/predictions",
        response_model=PredictionResponse,
        responses={422: {"model": PredictionErrorResponse, "description": "Invalid fields or unsupported species"}},
    )
    async def predict(
        request: Request,
        image: UploadFile = File(...),
        top_k: int = Form(3, alias="topK", ge=1, le=5),
    ):
        prediction = await run_prediction(request, image, top_k)
        if isinstance(prediction, JSONResponse):
            return prediction
        result, elapsed_ms = prediction
        plant = LabelScore(label=TOMATO, confidence=round(result.plant_confidence * 100, 2))
        diseases = [
            LabelScore(label=item.disease, confidence=round(item.confidence * 100, 2))
            for item in result.diseases
        ]
        return PredictionResponse(
            predictionId=str(uuid4()),
            modelVersion=getattr(app.state.model, "model_version", DEFAULT_MODEL_VERSION),
            plant=plant,
            disease=diseases[0],
            topPlantPredictions=[
                PlantPredictionScore(label=plant.label, confidence=plant.confidence, diseases=diseases)
            ],
            topDiseasePredictions=diseases,
            processingTimeMs=elapsed_ms,
        )

    return app


app = create_app()
