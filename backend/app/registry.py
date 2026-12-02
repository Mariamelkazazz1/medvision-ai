"""Specialty registry.

Each specialty is an independent model service described by:
  models/<specialty_id>/model.pt   - trained PyTorch weights (state_dict)
  models/<specialty_id>/meta.json  - written by training/train.py (classes, arch, version, metrics...)

A specialty is "available" only when BOTH files exist and load. Otherwise it is reported as
"coming_soon". Adding a new specialty = add a SpecialtyDef here + train a model. No other change.
"""
import json
from dataclasses import dataclass, field
from pathlib import Path

from .config import settings


@dataclass(frozen=True)
class SpecialtyDef:
    id: str
    title: str
    modality: str
    description: str
    input_hint: str
    default_arch: str
    default_classes: tuple[str, ...] | None  # None => taken from meta.json (dataset-dependent)
    normal_classes: tuple[str, ...]
    accepted_scan_types: tuple[str, ...]
    suggested_datasets: tuple[str, ...] = field(default_factory=tuple)


SPECIALTIES: dict[str, SpecialtyDef] = {
    s.id: s
    for s in [
        SpecialtyDef(
            id="pneumonia",
            title="Pneumonia Detection",
            modality="Chest X-ray",
            description="Binary classification of chest radiographs: Normal vs Pneumonia.",
            input_hint="Frontal chest X-ray (JPG/PNG/DICOM)",
            default_arch="efficientnet_b0",
            default_classes=("Normal", "Pneumonia"),
            normal_classes=("Normal",),
            accepted_scan_types=("Chest X-ray",),
            suggested_datasets=("Kermany et al. Chest X-Ray Images (CC BY 4.0)", "RSNA Pneumonia Detection"),
        ),
        SpecialtyDef(
            id="brain_tumor",
            title="Brain Tumor Classification",
            modality="Brain MRI",
            description="Four-class MRI classification: Glioma, Meningioma, Pituitary Tumor, No Tumor.",
            input_hint="Axial brain MRI slice (JPG/PNG/DICOM)",
            default_arch="resnet50",
            default_classes=("Glioma", "Meningioma", "No Tumor", "Pituitary Tumor"),
            normal_classes=("No Tumor",),
            accepted_scan_types=("Brain MRI",),
            suggested_datasets=("Brain Tumor MRI Dataset (Nickparvar, Kaggle) - verify license",),
        ),
        SpecialtyDef(
            id="breast_cancer",
            title="Breast Cancer Detection",
            modality="Mammogram",
            description="Three-class mammogram classification: Normal, Benign, Malignant.",
            input_hint="Mammogram image (JPG/PNG/DICOM)",
            default_arch="efficientnet_b0",
            default_classes=("Benign", "Malignant", "Normal"),
            normal_classes=("Normal",),
            accepted_scan_types=("Mammogram",),
            suggested_datasets=("CBIS-DDSM (TCIA)", "INbreast (request access)", "VinDr-Mammo"),
        ),
        SpecialtyDef(
            id="lung_disease",
            title="Lung Disease Classification",
            modality="Chest imaging",
            description="Multi-class chest imaging classification. Classes depend on the dataset the model is trained on.",
            input_hint="Chest X-ray or CT slice (JPG/PNG/DICOM)",
            default_arch="resnet50",
            default_classes=None,
            normal_classes=("Normal",),
            accepted_scan_types=("Chest X-ray", "Chest CT"),
            suggested_datasets=("NIH ChestX-ray14", "CheXpert (research license)", "COVID-QU-Ex"),
        ),
    ]
}


def specialty_dir(spec_id: str) -> Path:
    return settings.model_path / spec_id


def load_meta(spec_id: str) -> dict | None:
    meta_file = specialty_dir(spec_id) / "meta.json"
    if not meta_file.exists():
        return None
    try:
        return json.loads(meta_file.read_text())
    except (json.JSONDecodeError, OSError):
        return None


def weights_exist(spec_id: str) -> bool:
    return (specialty_dir(spec_id) / "model.pt").exists()


def specialty_status(spec_id: str) -> str:
    """'available' (trained model present), 'coming_soon' otherwise."""
    return "available" if weights_exist(spec_id) and load_meta(spec_id) else "coming_soon"


def describe(spec: SpecialtyDef) -> dict:
    meta = load_meta(spec.id)
    status = specialty_status(spec.id)
    return {
        "id": spec.id,
        "title": spec.title,
        "modality": spec.modality,
        "description": spec.description,
        "input_hint": spec.input_hint,
        "accepted_scan_types": list(spec.accepted_scan_types),
        "status": status,
        "classes": (meta or {}).get("classes") or (list(spec.default_classes) if spec.default_classes else []),
        "architecture": (meta or {}).get("architecture", spec.default_arch),
        "version": (meta or {}).get("version"),
        "dataset": (meta or {}).get("dataset"),
        "metrics": (meta or {}).get("test_metrics"),  # only real, measured test metrics
        "suggested_datasets": list(spec.suggested_datasets),
        "demo_mode_available": settings.allow_demo_mode,
    }
