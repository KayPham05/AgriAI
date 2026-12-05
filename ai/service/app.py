"""Internal HTTP API for GSMOCNN v8 tomato inference."""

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

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from PIL import Image, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from ai.service.gsmocnn_v8 import (
    DEFAULT_ARTIFACT_DIR,
    MODEL_VERSION,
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
MAX_IMAGE_BYTES = 15 * 1024 * 1024
MAX_IMAGE_PIXELS = 20_000_000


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
    model_factory: Callable[..., GsmocnnV8Predictor] = GsmocnnV8Predictor,
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.model = None
        app.state.inference_lock = asyncio.Lock()
        try:
            app.state.model = await run_in_threadpool(
                model_factory,
                artifact_dir=Path(
                    os.getenv("AGRIVISION_GSMOCNN_V8_DIR", str(DEFAULT_ARTIFACT_DIR))
                ),
            )
        except Exception:
            LOGGER.exception("Could not load inference checkpoints")
        yield
        app.state.model = None

    app = FastAPI(title="AgriVision AI Inference", lifespan=lifespan)

    async def run_prediction(
        image: UploadFile, top_k: int, *, allow_untyped_image: bool = False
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

        with tempfile.NamedTemporaryFile(suffix=".img", delete=False) as temporary:
            temporary.write(data)
            image_path = Path(temporary.name)

        try:
            started = perf_counter()
            async with app.state.inference_lock:
                probabilities = await run_in_threadpool(app.state.model.predict_image, image_path)
            result = rank_tomato_predictions(probabilities, top_k)
            if result is None:
                return error_response(422, "UNSUPPORTED_SPECIES", "Only tomato leaves are supported")
            return result, round((perf_counter() - started) * 1000, 2)
        except Exception:
            LOGGER.exception("Inference failed")
            return error_response(500, "INFERENCE_FAILED", "Prediction failed")
        finally:
            image_path.unlink(missing_ok=True)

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
    async def backend_predict(file: UploadFile = File(...)):
        prediction = await run_prediction(file, top_k=3, allow_untyped_image=True)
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
        image: UploadFile = File(...),
        top_k: int = Form(3, alias="topK", ge=1, le=5),
    ):
        prediction = await run_prediction(image, top_k)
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
            modelVersion=MODEL_VERSION,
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
