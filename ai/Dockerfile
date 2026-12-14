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
    && python -m pip install torch==2.14.0+cpu torchvision==0.29.0+cpu --index-url https://download.pytorch.org/whl/cpu \
    && python -m pip install -r /app/ai/requirements.txt

RUN groupadd --gid 10001 agrivision \
    && useradd --uid 10001 --gid agrivision --create-home --shell /usr/sbin/nologin agrivision \
    && mkdir -p /app/ai/models/checkpoints /app/ai/models/outputs

COPY . /app/ai
USER 10001:10001

EXPOSE 8000

CMD ["python", "-m", "uvicorn", "ai.service.app:app", "--host", "0.0.0.0", "--port", "8000"]
