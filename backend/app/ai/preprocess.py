"""Image loading, validation and model-specific preprocessing (OpenCV + NumPy)."""
from __future__ import annotations

import io
from dataclasses import dataclass

import cv2
import numpy as np

ALLOWED_EXT = {".jpg", ".jpeg", ".png", ".dcm"}
MIN_SIDE = 64
MAX_SIDE = 12000
IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)


class InvalidImageError(ValueError):
    pass


@dataclass
class LoadedImage:
    rgb: np.ndarray  # uint8 HxWx3, original resolution
    source: str  # "raster" | "dicom"


def _load_dicom(data: bytes) -> np.ndarray:
    try:
        import pydicom
        from pydicom.pixels import apply_voi_lut  # pydicom >= 3
    except Exception:  # pragma: no cover
        try:
            import pydicom
            from pydicom.pixel_data_handlers.util import apply_voi_lut
        except Exception as e:
            raise InvalidImageError("DICOM support requires pydicom") from e
    try:
        ds = pydicom.dcmread(io.BytesIO(data), force=False)
        arr = ds.pixel_array.astype(np.float32)
    except Exception as e:
        raise InvalidImageError(f"Could not read DICOM pixel data: {e}") from e
    if arr.ndim == 3 and arr.shape[-1] not in (3, 4):  # multi-frame: take middle frame
        arr = arr[arr.shape[0] // 2]
    try:
        arr = apply_voi_lut(arr, ds).astype(np.float32)
    except Exception:
        pass
    if getattr(ds, "PhotometricInterpretation", "") == "MONOCHROME1":
        arr = arr.max() - arr
    lo, hi = np.percentile(arr, (0.5, 99.5))
    if hi <= lo:
        raise InvalidImageError("DICOM image has no dynamic range")
    arr = np.clip((arr - lo) / (hi - lo), 0, 1)
    arr = (arr * 255).astype(np.uint8)
    if arr.ndim == 2:
        arr = cv2.cvtColor(arr, cv2.COLOR_GRAY2RGB)
    return arr[..., :3]


def load_image(data: bytes, filename: str) -> LoadedImage:
    ext = "." + filename.lower().rsplit(".", 1)[-1] if "." in filename else ""
    if ext not in ALLOWED_EXT:
        raise InvalidImageError(f"Unsupported file type '{ext or 'none'}'. Allowed: JPG, JPEG, PNG, DICOM (.dcm)")
    if not data:
        raise InvalidImageError("Uploaded file is empty")

    if ext == ".dcm":
        rgb, source = _load_dicom(data), "dicom"
    else:
        buf = np.frombuffer(data, dtype=np.uint8)
        bgr = cv2.imdecode(buf, cv2.IMREAD_COLOR)
        if bgr is None:
            raise InvalidImageError("File is not a valid image or is corrupted")
        rgb, source = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB), "raster"

    h, w = rgb.shape[:2]
    if min(h, w) < MIN_SIDE:
        raise InvalidImageError(f"Image too small ({w}x{h}); minimum side is {MIN_SIDE}px")
    if max(h, w) > MAX_SIDE:
        raise InvalidImageError(f"Image too large ({w}x{h}); maximum side is {MAX_SIDE}px")
    if float(rgb.std()) < 1.0:
        raise InvalidImageError("Image appears blank (no contrast)")
    return LoadedImage(rgb=rgb, source=source)


def preprocess_for_model(
    rgb: np.ndarray,
    size: int = 224,
    mean: tuple[float, float, float] = IMAGENET_MEAN,
    std: tuple[float, float, float] = IMAGENET_STD,
    use_clahe: bool = False,
):
    """Resize -> (optional CLAHE) -> scale to [0,1] -> normalize -> CHW tensor (1,3,H,W).

    Returns (tensor, resized_rgb_uint8). The resized image is what Grad-CAM is overlaid on.
    use_clahe must match what was used during training (stored in meta.json).
    """
    import torch

    resized = cv2.resize(rgb, (size, size), interpolation=cv2.INTER_AREA)
    if use_clahe:
        lab = cv2.cvtColor(resized, cv2.COLOR_RGB2LAB)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        lab[..., 0] = clahe.apply(lab[..., 0])
        resized = cv2.cvtColor(lab, cv2.COLOR_LAB2RGB)
    x = resized.astype(np.float32) / 255.0
    x = (x - np.array(mean, dtype=np.float32)) / np.array(std, dtype=np.float32)
    x = np.transpose(x, (2, 0, 1))[None, ...]
    return torch.from_numpy(np.ascontiguousarray(x)), resized
