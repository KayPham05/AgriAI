"""DINOv2-Base KD (ViTFoundationV9_1) inference architecture with exact checkpoint keys."""

import timm
import torch
import torch.nn.functional as F
from torch import Tensor, nn


class UnifiedV9_1Head(nn.Module):
    def __init__(
        self,
        in_dim: int,
        num_plants: int = 2,
        num_diseases: int = 11,
        num_aux: int = 8,
        use_cosine: bool = True,
    ) -> None:
        super().__init__()
        self.use_cosine = use_cosine
        self.norm = nn.LayerNorm(in_dim)
        self.drop = nn.Dropout(0.25)
        self.plant_head = nn.Linear(in_dim, num_plants)
        if use_cosine:
            self.disease_weight = nn.Parameter(torch.randn(num_diseases, in_dim) * 0.02)
            self.cosine_scale = nn.Parameter(torch.tensor(20.0))
        else:
            self.disease_head = nn.Linear(in_dim, num_diseases)
        # Keep training auxiliary heads for strict checkpoint loading.
        self.leafspot_aux = nn.Sequential(
            nn.Linear(in_dim, 128), nn.GELU(), nn.Dropout(0.2), nn.Linear(128, 4)
        )
        self.aux_species_head = nn.Sequential(
            nn.Linear(in_dim, 128), nn.GELU(), nn.Dropout(0.2), nn.Linear(128, num_aux)
        )
        self.proj_head = nn.Sequential(
            nn.Linear(in_dim, 256), nn.GELU(), nn.Linear(256, 128)
        )

    def forward(self, features: Tensor) -> tuple[Tensor, Tensor]:
        normalized = self.drop(self.norm(features))
        if self.use_cosine:
            scale = self.cosine_scale.clamp(5.0, 40.0)
            disease = scale * F.linear(
                F.normalize(normalized, dim=1),
                F.normalize(self.disease_weight, dim=1),
            )
        else:
            disease = self.disease_head(normalized)
        return self.plant_head(normalized), disease


class Dinov2BaseKdNet(nn.Module):
    def __init__(
        self,
        backbone_name: str = "vit_base_patch14_reg4_dinov2.lvd142m",
        img_size: int = 392,
        num_plants: int = 2,
        num_diseases: int = 11,
        num_aux: int = 8,
        use_cosine: bool = True,
    ) -> None:
        super().__init__()
        kwargs: dict[str, object] = {"pretrained": False, "num_classes": 0}
        if "dinov2" in backbone_name:
            kwargs["img_size"] = img_size
        self.backbone = timm.create_model(backbone_name, **kwargs)
        dim = self.backbone.num_features
        self.num_prefix = getattr(self.backbone, "num_prefix_tokens", 1)
        self.gem_p = nn.Parameter(torch.tensor(2.5))
        self.fuse = nn.Sequential(
            nn.Linear(dim * 2, 512), nn.LayerNorm(512), nn.GELU()
        )
        self.head = UnifiedV9_1Head(
            512, num_plants, num_diseases, num_aux, use_cosine=use_cosine
        )

    def forward(self, images: Tensor) -> tuple[Tensor, Tensor]:
        # images: (B, 3, H, W) -> tokens: (B, num_prefix + num_patches, dim)
        tokens = self.backbone.forward_features(images)
        tokens_fp32 = tokens.float().clamp(-1e4, 1e4)
        power = self.gem_p.clamp(1.0, 4.0)
        gem = (
            F.relu(tokens_fp32[:, self.num_prefix :])
            .clamp(min=1e-6)
            .pow(power)
            .mean(dim=1)
            .pow(1.0 / power)
        )
        fused = self.fuse(torch.cat((tokens_fp32[:, 0], gem), dim=1))
        return self.head(fused)
