"""Pinned GSMOCNN v8 artifact loading and tomato inference."""

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path

import torch
from PIL import Image
from torch import Tensor, nn
from torchvision import transforms

from ai.configs.plant_disease_mapping import get_plant_to_diseases
from ai.networks.gsmocnn_v8 import GsmoV8Net, PmjdmV8Net

ARTIFACT_REVISION = "ca3603b9058149412bf3db444139584de58c1736"
DEFAULT_ARTIFACT_DIR = Path(__file__).resolve().parents[1] / "models/checkpoints/gsmocnn-v8"
MODEL_VERSION = "gsmocnn-v8"
TOMATO = "Ca_chua"
TOMATO_DISEASES = tuple(sorted(get_plant_to_diseases("v1.4")[TOMATO]))
OUTSIDE_INDEX = len(TOMATO_DISEASES)
PAIR_INDICES = tuple((0, index) for index in range(OUTSIDE_INDEX)) + ((1, OUTSIDE_INDEX),)
CLASS_NAMES = tuple(f"{TOMATO}___{disease}" for disease in TOMATO_DISEASES) + (
    "Khong_phai_ca_chua___Khong_phai_ca_chua",
)
ARTIFACT_SHA256 = {
    "ensemble.json": "75b6156edaad47d3ebd1213a27221e7a5c4e6f251beaacd8ad1ddae1e5a4dc59",
    "gsmo.pth": "1bbd7ecae64d4adf4f22352a734db6b231cc119f9c484670ae43875d5f252b6b",
    "pmjdm_inspired.pth": "5ae6fe57eef476a56a4ccac7239471033931de7efbe3c76ded6e0f311ec548f4",
}
EXPECTED_ENSEMBLE = {
    "alpha": 0.4,
    "T_gsmo": 1.0,
    "T_pmjdm": 1.0,
    "sizes": {"gsmo": 299, "pmjdm_inspired": 384},
    "labels": list(CLASS_NAMES),
}


@dataclass(frozen=True)
class DiseasePrediction:
    class_index: int
    confidence: float

    @property
    def disease(self) -> str:
        return TOMATO_DISEASES[self.class_index]

    @property
    def class_name(self) -> str:
        return CLASS_NAMES[self.class_index]


@dataclass(frozen=True)
class TomatoPrediction:
    plant_confidence: float
    diseases: tuple[DiseasePrediction, ...]


def rank_tomato_predictions(probabilities: Tensor, top_k: int) -> TomatoPrediction | None:
    if probabilities.shape != (len(CLASS_NAMES),):
        raise ValueError("Expected one score for each GSMOCNN v8 class")
    if (
        not torch.isfinite(probabilities).all()
        or (probabilities < 0).any()
        or (probabilities > 1).any()
        or not torch.isclose(probabilities.sum(), probabilities.new_tensor(1.0))
    ):
        raise ValueError("Invalid GSMOCNN v8 probability distribution")
    # Decide on all 11 scores before the tomato-only response is constructed.
    if probabilities.argmax().item() == OUTSIDE_INDEX:
        return None

    tomato_scores = probabilities[:OUTSIDE_INDEX]
    scores, indices = tomato_scores.topk(top_k)
    return TomatoPrediction(
        plant_confidence=tomato_scores.sum().item(),
        diseases=tuple(
            DiseasePrediction(index, score)
            for index, score in zip(indices.tolist(), scores.tolist())
        ),
    )


def _verify_artifact(filename: str, contents_sha256: str) -> None:
    if contents_sha256 != ARTIFACT_SHA256[filename]:
        raise ValueError(f"{filename} SHA-256 does not match GSMOCNN v8 revision {ARTIFACT_REVISION}")


def _load_branch(model: nn.Module, checkpoint: Path, device: torch.device) -> nn.Module:
    with checkpoint.open("rb") as stream:
        _verify_artifact(checkpoint.name, hashlib.file_digest(stream, "sha256").hexdigest())
        stream.seek(0)
        state = torch.load(stream, map_location="cpu", weights_only=True)
    model.load_state_dict(state["model_state"], strict=True)
    return model.to(device=device, memory_format=torch.channels_last).eval()


def _make_transform(size: int) -> transforms.Compose:
    return transforms.Compose([
        transforms.Resize((size, size), interpolation=transforms.InterpolationMode.BILINEAR),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])


class GsmocnnV8Predictor:
    model_version = MODEL_VERSION

    def __init__(self, *, artifact_dir: Path):
        manifest = (artifact_dir / "ensemble.json").read_bytes()
        _verify_artifact("ensemble.json", hashlib.sha256(manifest).hexdigest())
        ensemble = json.loads(manifest)
        if ensemble != EXPECTED_ENSEMBLE:
            raise ValueError("GSMOCNN v8 ensemble is incompatible with the v1.4 catalog mapping")

        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.pairs = torch.tensor(PAIR_INDICES, device=self.device)
        self.gsmo = _load_branch(
            GsmoV8Net(2, len(CLASS_NAMES)), artifact_dir / "gsmo.pth", self.device
        )
        self.pmjdm = _load_branch(
            PmjdmV8Net(2, len(CLASS_NAMES)), artifact_dir / "pmjdm_inspired.pth", self.device
        )
        self.gsmo_transform = _make_transform(ensemble["sizes"]["gsmo"])
        self.pmjdm_transform = _make_transform(ensemble["sizes"]["pmjdm_inspired"])
        self.alpha = ensemble["alpha"]
        self.gsmo_temperature = ensemble["T_gsmo"]
        self.pmjdm_temperature = ensemble["T_pmjdm"]

    def _branch_probabilities(
        self, model: nn.Module, inputs: Tensor, temperature: float
    ) -> Tensor:
        scores = []
        for view in (inputs, inputs.flip(dims=(3,))):
            plant, disease = model(view)
            plant_scores = plant.float().log_softmax(dim=1)[:, self.pairs[:, 0]]
            disease_scores = disease.float().log_softmax(dim=1)[:, self.pairs[:, 1]]
            scores.append(plant_scores + disease_scores)
        average = (scores[0] + scores[1]) * 0.5
        return (average / temperature).softmax(dim=1)[0]

    @torch.inference_mode()
    def predict_image(self, image_path: Path) -> Tensor:
        with Image.open(image_path) as opened:
            image = opened.convert("RGB")
        gsmo_input = self.gsmo_transform(image).unsqueeze(0).to(
            device=self.device, memory_format=torch.channels_last
        )
        pmjdm_input = self.pmjdm_transform(image).unsqueeze(0).to(
            device=self.device, memory_format=torch.channels_last
        )
        gsmo = self._branch_probabilities(self.gsmo, gsmo_input, self.gsmo_temperature)
        pmjdm = self._branch_probabilities(self.pmjdm, pmjdm_input, self.pmjdm_temperature)
        return (self.alpha * gsmo + (1 - self.alpha) * pmjdm).cpu()
