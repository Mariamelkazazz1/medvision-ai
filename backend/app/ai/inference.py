"""Per-specialty inference service with lazy loading and explicit failure modes."""
from __future__ import annotations

import threading
import time
from dataclasses import dataclass

import numpy as np
import torch

from .. import registry
from .gradcam import GradCAM
from .models import build_model, gradcam_target_layer
from .preprocess import IMAGENET_MEAN, IMAGENET_STD, preprocess_for_model


class ModelUnavailableError(RuntimeError):
    """No trained model for this specialty (-> 'Coming Soon')."""


class ModelLoadError(RuntimeError):
    """Model files exist but could not be loaded."""


@dataclass
class Prediction:
    predicted_class: str
    confidence: float
    probabilities: dict[str, float]
    is_abnormal: bool
    architecture: str
    version: str
    processing_ms: int
    resized_rgb: np.ndarray
    cam: np.ndarray  # float32 [0,1] at model input resolution


class SpecialtyModel:
    def __init__(self, spec_id: str):
        self.spec_id = spec_id
        spec = registry.SPECIALTIES[spec_id]
        meta = registry.load_meta(spec_id)
        weights = registry.specialty_dir(spec_id) / "model.pt"
        if not meta or not weights.exists():
            raise ModelUnavailableError(f"No trained model found for '{spec_id}'")
        try:
            self.classes: list[str] = list(meta["classes"])
            self.arch: str = meta.get("architecture", spec.default_arch)
            self.version: str = str(meta.get("version", "unversioned"))
            self.size: int = int(meta.get("input_size", 224))
            self.mean = tuple(meta.get("mean", IMAGENET_MEAN))
            self.std = tuple(meta.get("std", IMAGENET_STD))
            self.use_clahe: bool = bool(meta.get("use_clahe", False))
            self.normal = {c.lower() for c in spec.normal_classes}
            self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
            net = build_model(self.arch, len(self.classes), pretrained=False)
            state = torch.load(weights, map_location="cpu", weights_only=True)
            net.load_state_dict(state)
            self.net = net.to(self.device).eval()
        except Exception as e:
            raise ModelLoadError(f"Failed to load model for '{spec_id}': {e}") from e
        self._lock = threading.Lock()  # Grad-CAM hooks are not re-entrant

    def predict(self, rgb: np.ndarray) -> Prediction:
        t0 = time.perf_counter()
        x, resized = preprocess_for_model(rgb, self.size, self.mean, self.std, self.use_clahe)
        x = x.to(self.device)
        with self._lock:
            cam_engine = GradCAM(self.net, gradcam_target_layer(self.net, self.arch))
            try:
                cam, logits, idx = cam_engine(x)
            finally:
                cam_engine.remove()
        probs = torch.softmax(logits, dim=1)[0].cpu().numpy()
        name = self.classes[idx]
        return Prediction(
            predicted_class=name,
            confidence=float(probs[idx]),
            probabilities={c: float(p) for c, p in zip(self.classes, probs)},
            is_abnormal=name.lower() not in self.normal,
            architecture=self.arch,
            version=self.version,
            processing_ms=int((time.perf_counter() - t0) * 1000),
            resized_rgb=resized,
            cam=cam,
        )


_cache: dict[str, SpecialtyModel] = {}
_cache_lock = threading.Lock()


def get_model(spec_id: str) -> SpecialtyModel:
    with _cache_lock:
        if spec_id not in _cache:
            _cache[spec_id] = SpecialtyModel(spec_id)
        return _cache[spec_id]


def evict(spec_id: str) -> None:
    with _cache_lock:
        _cache.pop(spec_id, None)
