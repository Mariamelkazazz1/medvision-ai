"""Real Grad-CAM implemented with forward/backward hooks on the trained network."""
from __future__ import annotations

import cv2
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F


class GradCAM:
    def __init__(self, model: nn.Module, target_layer: nn.Module):
        self.model = model
        self._acts: torch.Tensor | None = None
        self._grads: torch.Tensor | None = None
        self._h1 = target_layer.register_forward_hook(self._fwd)
        self._h2 = target_layer.register_full_backward_hook(self._bwd)

    def _fwd(self, _m, _i, out):
        self._acts = out

    def _bwd(self, _m, _gi, go):
        self._grads = go[0]

    def remove(self):
        self._h1.remove()
        self._h2.remove()

    def __call__(self, x: torch.Tensor, class_idx: int | None = None):
        """Returns (cam in [0,1] at input resolution as HxW float32, logits, class_idx)."""
        self.model.zero_grad(set_to_none=True)
        x = x.clone().requires_grad_(True)
        logits = self.model(x)
        if class_idx is None:
            class_idx = int(logits.argmax(dim=1).item())
        logits[0, class_idx].backward()
        assert self._acts is not None and self._grads is not None
        weights = self._grads.mean(dim=(2, 3), keepdim=True)  # GAP of gradients
        cam = F.relu((weights * self._acts).sum(dim=1, keepdim=True))
        cam = F.interpolate(cam, size=x.shape[-2:], mode="bilinear", align_corners=False)
        cam = cam[0, 0].detach().cpu().numpy()
        cam -= cam.min()
        if cam.max() > 1e-8:
            cam /= cam.max()
        return cam.astype(np.float32), logits.detach(), class_idx


def colorize(cam: np.ndarray) -> np.ndarray:
    """Blue (low) -> yellow (moderate) -> red (high). Returns RGB uint8."""
    stops = np.array(
        [
            [0.0, 40, 80, 255],
            [0.5, 255, 225, 40],
            [1.0, 255, 40, 30],
        ],
        dtype=np.float32,
    )
    c = np.clip(cam, 0, 1)
    r = np.interp(c, stops[:, 0], stops[:, 1])
    g = np.interp(c, stops[:, 0], stops[:, 2])
    b = np.interp(c, stops[:, 0], stops[:, 3])
    return np.stack([r, g, b], axis=-1).astype(np.uint8)


def overlay(rgb: np.ndarray, cam: np.ndarray, alpha: float = 0.45) -> tuple[np.ndarray, np.ndarray]:
    """Returns (heatmap_rgb, overlay_rgb), both at the resolution of `rgb`."""
    h, w = rgb.shape[:2]
    cam_r = cv2.resize(cam, (w, h), interpolation=cv2.INTER_CUBIC)
    heat = colorize(cam_r)
    blended = cv2.addWeighted(rgb, 1 - alpha, heat, alpha, 0)
    return heat, blended
