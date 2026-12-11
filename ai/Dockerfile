FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    AGRIVISION_DATASET_VERSION=v1.4 \
    AGRIVISION_MODEL_VERSION=dinov2-base-kd \
    AGRIVISION_DINOV2_BASE_KD_DIR=/app/ai/models/checkpoints/dino_base_kd \
    AGRIVISION_GSMOCNN_V8_DIR=/app/ai/models/checkpoints/gsmocnn-v8

COPY requirements.txt /app/ai/requirements.txt
RUN python -m pip install --upgrade pip \
    && python -m pip install torch==2.8.0 torchvision==0.23.0 --index-url https://download.pytorch.org/whl/cpu \
    && python -m pip install -r /app/ai/requirements.txt

COPY . /app/ai

EXPOSE 8000

CMD ["python", "-m", "uvicorn", "ai.service.app:app", "--host", "0.0.0.0", "--port", "8000"]
