"""Pinned DINOv2-Base KD artifact loading and tomato inference."""

import hashlib
from pathlib import Path

import torch
from PIL import Image
from torch import Tensor
from torchvision import transforms

from ai.networks.dinov2_base_kd import Dinov2BaseKdNet
from ai.service.gsmocnn_v8 import CLASS_NAMES, OUTSIDE_INDEX, PAIR_INDICES

ARTIFACT_REVISION = "11a3a387dabad379d7d336c68ac846ec7a0f3252"
DEFAULT_ARTIFACT_DIR = Path(__file__).resolve().parents[1] / "models/checkpoints/dino_base_kd"
MODEL_VERSION = "dinov2-base-kd"
CHECKPOINT_FILENAME = "dinov2_base_kd.pth"
BACKBONE_NAME = "vit_base_patch14_reg4_dinov2.lvd142m"
IMAGE_SIZE = 392
DEFAULT_MEAN = (0.485, 0.456, 0.406)
DEFAULT_STD = (0.229, 0.224, 0.225)
PLANT_GATE_WEIGHT = 1.6
TAU_PLANT = 0.7
ARTIFACT_SHA256 = {
    CHECKPOINT_FILENAME: "255c75d9e26e932580259f45903e03abf3703f59fd6019fbc9445239b7b7e5b4",
}


class AspectPadResize:
    """Resize preserving aspect ratio and pad to a square canvas."""

    def __init__(self, size: int = IMAGE_SIZE, fill: tuple[int, int, int] = (124, 116, 104)) -> None:
        self.size = size
        self.fill = fill

    def __call__(self, image: Image.Image) -> Image.Image:
        if image.size == (self.size, self.size):
            return image
        width, height = image.size
        scale = min(self.size / width, self.size / height)
        new_width = max(1, min(self.size, round(width * scale)))
        new_height = max(1, min(self.size, round(height * scale)))
        resized = image.resize((new_width, new_height), Image.Resampling.BILINEAR)
        canvas = Image.new("RGB", (self.size, self.size), self.fill)
        canvas.paste(resized, ((self.size - resized.width) // 2, (self.size - resized.height) // 2))
        return canvas


def _verify_artifact(filename: str, contents_sha256: str) -> None:
    if contents_sha256 != ARTIFACT_SHA256[filename]:
        raise ValueError(
            f"{filename} SHA-256 does not match DINOv2-Base KD revision {ARTIFACT_REVISION}"
        )


def _make_transform(
    size: int, mean: tuple[float, float, float], std: tuple[float, float, float]
) -> transforms.Compose:
    return transforms.Compose([
        AspectPadResize(size=size),
        transforms.ToTensor(),
        transforms.Normalize(mean, std),
    ])


class Dinov2BaseKdPredictor:
    model_version = MODEL_VERSION

    def __init__(
        self,
        *,
        artifact_dir: Path,
        plant_gate_weight: float = PLANT_GATE_WEIGHT,
        tau_plant: float = TAU_PLANT,
    ) -> None:
        checkpoint_path = artifact_dir / CHECKPOINT_FILENAME
        with checkpoint_path.open("rb") as stream:
            _verify_artifact(CHECKPOINT_FILENAME, hashlib.file_digest(stream, "sha256").hexdigest())
            stream.seek(0)
            state = torch.load(stream, map_location="cpu", weights_only=True)

        backbone = state.get("backbone", BACKBONE_NAME)
        image_size = int(state.get("size", IMAGE_SIZE))
        if backbone != BACKBONE_NAME or image_size != IMAGE_SIZE:
            raise ValueError(
                f"Incompatible DINOv2-Base KD metadata: backbone={backbone}, size={image_size}"
            )

        mean = tuple(float(v) for v in state.get("mean", DEFAULT_MEAN))
        std = tuple(float(v) for v in state.get("std", DEFAULT_STD))

        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.pairs = torch.tensor(PAIR_INDICES, device=self.device)
        self.plant_gate_weight = plant_gate_weight
        self.tau_plant = tau_plant
        self.model = Dinov2BaseKdNet(
            backbone_name=BACKBONE_NAME,
            img_size=IMAGE_SIZE,
            num_plants=2,
            num_diseases=len(CLASS_NAMES),
        )
        self.model.load_state_dict(state["model_state"], strict=True)
        self.model = self.model.to(device=self.device).eval()
        self.transform = _make_transform(IMAGE_SIZE, mean, std)

    def _view_scores(self, inputs: Tensor) -> tuple[Tensor, Tensor]:
        plant, disease = self.model(inputs)
        plant_fp32 = plant.float()
        disease_fp32 = disease.float()
        pair_scores = (
            self.plant_gate_weight * plant_fp32.log_softmax(dim=1)[:, self.pairs[:, 0]]
            + disease_fp32.log_softmax(dim=1)[:, self.pairs[:, 1]]
        )
        p_tomato = plant_fp32.softmax(dim=1)[:, 0]
        return pair_scores, p_tomato

    @torch.inference_mode()
    def predict_image(self, image_path: Path) -> Tensor:
        with Image.open(image_path) as opened:
            image = opened.convert("RGB")
        inputs = self.transform(image).unsqueeze(0).to(device=self.device)
        scores_1, p_tomato_1 = self._view_scores(inputs)
        scores_2, p_tomato_2 = self._view_scores(inputs.flip(dims=(3,)))

        average_scores = 0.5 * (scores_1 + scores_2)
        p_tomato = 0.5 * (p_tomato_1 + p_tomato_2)
        probabilities = average_scores.softmax(dim=1)[0]

        if p_tomato.item() < self.tau_plant and probabilities.argmax().item() != OUTSIDE_INDEX:
            gated = torch.zeros_like(probabilities)
            gated[OUTSIDE_INDEX] = 1.0
            return gated.cpu()
        return probabilities.cpu()
