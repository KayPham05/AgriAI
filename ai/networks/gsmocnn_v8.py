"""GSMOCNN v8 inference architectures with the notebook's checkpoint keys."""

import torch
from torch import Tensor, nn
from torchvision.models import convnext_tiny, inception_v3


class ChannelAttention(nn.Module):
    def __init__(self, channels: int, reduction: int = 16):
        super().__init__()
        reduced = max(8, channels // reduction)
        self.avg_pool = nn.AdaptiveAvgPool2d(1)
        self.max_pool = nn.AdaptiveMaxPool2d(1)
        self.fc = nn.Sequential(
            nn.Conv2d(channels, reduced, 1, bias=False),
            nn.ReLU(inplace=True),
            nn.Conv2d(reduced, channels, 1, bias=False),
        )
        self.sigmoid = nn.Sigmoid()

    def forward(self, features: Tensor) -> Tensor:
        attention = self.fc(self.avg_pool(features)) + self.fc(self.max_pool(features))
        return features * self.sigmoid(attention)


class SpatialAttention(nn.Module):
    def __init__(self, kernel_size: int = 7):
        super().__init__()
        self.conv = nn.Conv2d(2, 1, kernel_size, padding=kernel_size // 2, bias=False)
        self.sigmoid = nn.Sigmoid()

    def forward(self, features: Tensor) -> Tensor:
        average = features.mean(dim=1, keepdim=True)
        maximum = features.max(dim=1, keepdim=True).values
        return features * self.sigmoid(self.conv(torch.cat((average, maximum), dim=1)))


class CBAMBlock(nn.Module):
    def __init__(self, channels: int):
        super().__init__()
        self.ca = ChannelAttention(channels)
        self.sa = SpatialAttention()

    def forward(self, features: Tensor) -> Tensor:
        return self.sa(self.ca(features))


class GsmoV8Net(nn.Module):
    def __init__(self, num_plants: int, num_diseases: int):
        super().__init__()
        self.backbone = inception_v3(
            weights=None, init_weights=False, aux_logits=False, transform_input=False
        )
        width = self.backbone.fc.in_features
        self.backbone.fc = nn.Identity()
        self.cbam_spatial = nn.Sequential(
            nn.Linear(width, width // 4), nn.GELU(), nn.Dropout(0.2),
            nn.Linear(width // 4, width), nn.Sigmoid(),
        )
        # Keep the training projection parameters for strict checkpoint loading.
        self.proj_head = nn.Sequential(nn.Linear(width, 256), nn.GELU(), nn.Linear(256, 128))
        self.plant_temp = nn.Sequential(
            nn.Linear(width, 256), nn.ReLU(), nn.Dropout(0.2), nn.Linear(256, num_plants)
        )
        self.disease_temp = nn.Sequential(
            nn.Linear(width, 256), nn.ReLU(), nn.Dropout(0.2), nn.Linear(256, num_diseases)
        )
        self.plant_final = nn.Linear(width + num_diseases, num_plants)
        self.disease_final = nn.Linear(width + num_plants, num_diseases)

    def forward(self, images: Tensor) -> tuple[Tensor, Tensor]:
        features = self.backbone(images)
        features = features * self.cbam_spatial(features)
        plant_context = self.plant_temp(features).softmax(dim=1)
        disease_context = self.disease_temp(features).softmax(dim=1)
        plant = self.plant_final(torch.cat((features, disease_context), dim=1))
        disease = self.disease_final(torch.cat((features, plant_context), dim=1))
        return plant, disease


class PmjdmV8Net(nn.Module):
    def __init__(self, num_plants: int, num_diseases: int):
        super().__init__()
        self.backbone = convnext_tiny(weights=None).features
        channels = (96, 192, 384, 768)
        self.cbam_blocks = nn.ModuleList(CBAMBlock(width) for width in channels)
        self.projections = nn.ModuleList(
            nn.Sequential(nn.Linear(width, 256), nn.LayerNorm(256), nn.GELU())
            for width in channels
        )
        self.scale_gate = nn.Linear(256, 1)
        self.proj_head = nn.Sequential(nn.Linear(256, 128))
        self.plant_head = nn.Sequential(nn.Dropout(0.25), nn.Linear(256, num_plants))
        self.disease_head = nn.Sequential(nn.Dropout(0.25), nn.Linear(256, num_diseases))

    def forward(self, images: Tensor) -> tuple[Tensor, Tensor]:
        features = images
        scales = []
        for index, layer in enumerate(self.backbone):
            features = layer(features)
            if index % 2 == 1:
                stage = index // 2
                pooled = self.cbam_blocks[stage](features).mean(dim=(-2, -1))
                scales.append(self.projections[stage](pooled))
        stages = torch.stack(scales, dim=1)
        weights = self.scale_gate(stages).softmax(dim=1)
        fused = (stages * weights).sum(dim=1)
        return self.plant_head(fused), self.disease_head(fused)
