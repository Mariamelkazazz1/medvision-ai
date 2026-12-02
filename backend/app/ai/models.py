"""Model factory shared by inference and training so architectures always match."""
import torch.nn as nn
from torchvision import models

SUPPORTED = ("efficientnet_b0", "resnet50", "resnet18")


def build_model(arch: str, num_classes: int, pretrained: bool = False) -> nn.Module:
    if arch == "efficientnet_b0":
        w = models.EfficientNet_B0_Weights.DEFAULT if pretrained else None
        m = models.efficientnet_b0(weights=w)
        m.classifier[1] = nn.Linear(m.classifier[1].in_features, num_classes)
    elif arch == "resnet50":
        w = models.ResNet50_Weights.DEFAULT if pretrained else None
        m = models.resnet50(weights=w)
        m.fc = nn.Linear(m.fc.in_features, num_classes)
    elif arch == "resnet18":
        w = models.ResNet18_Weights.DEFAULT if pretrained else None
        m = models.resnet18(weights=w)
        m.fc = nn.Linear(m.fc.in_features, num_classes)
    else:
        raise ValueError(f"Unsupported architecture '{arch}'. Supported: {SUPPORTED}")
    return m


def gradcam_target_layer(model: nn.Module, arch: str) -> nn.Module:
    """Last convolutional block - standard Grad-CAM target."""
    if arch == "efficientnet_b0":
        return model.features[-1]
    if arch in ("resnet50", "resnet18"):
        return model.layer4[-1]
    raise ValueError(f"No Grad-CAM target for '{arch}'")
