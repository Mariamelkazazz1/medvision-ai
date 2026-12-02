import hashlib
import re
from pathlib import Path

import cv2
import numpy as np
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from .. import registry
from ..ai.gradcam import colorize, overlay
from ..ai.inference import ModelLoadError, ModelUnavailableError, get_model
from ..ai.preprocess import InvalidImageError, load_image, preprocess_for_model
from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..models import Analysis, Patient, Role, Scan, User
from ..schemas import AnalysisOut

router = APIRouter(prefix="/api/analysis", tags=["analysis"])

PSEUDO_ID_RE = re.compile(r"^[A-Za-z0-9_\-]{1,64}$")
DISPLAY_MAX_SIDE = 2048


def _save_png(path: Path, rgb: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if not cv2.imwrite(str(path), cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)):
        raise OSError(f"Could not write {path}")


def _cap(rgb: np.ndarray, max_side: int = DISPLAY_MAX_SIDE) -> np.ndarray:
    h, w = rgb.shape[:2]
    s = max(h, w)
    if s <= max_side:
        return rgb
    k = max_side / s
    return cv2.resize(rgb, (int(w * k), int(h * k)), interpolation=cv2.INTER_AREA)


def _to_out(a: Analysis) -> AnalysisOut:
    out = AnalysisOut.model_validate(a)
    out.patient_id = a.scan.patient.pseudo_id
    out.has_gradcam = bool(a.gradcam_path)
    return out


def _get_owned(db: Session, user: User, analysis_id: int) -> Analysis:
    a = db.get(Analysis, analysis_id)
    if not a or (a.user_id != user.id and user.role != Role.administrator):
        raise HTTPException(404, "Analysis not found")
    return a


@router.post("/{specialty_id}", response_model=AnalysisOut, status_code=201)
async def run_analysis(
    specialty_id: str,
    file: UploadFile = File(...),
    patient_id: str = Form(...),
    scan_type: str = Form(...),
    demo: bool = Form(False),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    spec = registry.SPECIALTIES.get(specialty_id)
    if not spec:
        raise HTTPException(404, "Unknown specialty")
    if not PSEUDO_ID_RE.match(patient_id):
        raise HTTPException(422, "Patient ID must be 1-64 chars: letters, digits, '-' or '_'. Use a pseudonymous ID, never a real name.")
    if scan_type not in spec.accepted_scan_types:
        raise HTTPException(422, f"Scan type must be one of: {', '.join(spec.accepted_scan_types)}")

    # ---- read + validate upload
    limit = settings.max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, f"File exceeds {settings.max_upload_mb} MB limit")
    try:
        img = load_image(data, file.filename or "")
    except InvalidImageError as e:
        raise HTTPException(415 if "Unsupported" in str(e) else 400, str(e))

    # ---- resolve model BEFORE persisting anything
    model = None
    mode = "model"
    try:
        model = get_model(specialty_id)
    except ModelUnavailableError:
        if not (demo and settings.allow_demo_mode):
            raise HTTPException(
                503,
                {"code": "coming_soon", "message": f"The {spec.title} model is not available yet (Coming Soon). "
                 "No prediction was generated."},
            )
        mode = "demo"
    except ModelLoadError as e:
        raise HTTPException(500, {"code": "model_load_error", "message": str(e)})

    # ---- persist scan (derived PNG only; raw upload is discarded so DICOM headers / PHI are never stored)
    patient = db.query(Patient).filter(Patient.pseudo_id == patient_id, Patient.owner_id == user.id).first()
    if not patient:
        patient = Patient(pseudo_id=patient_id, owner_id=user.id)
        db.add(patient)
        db.flush()
    display = _cap(img.rgb)
    sha = hashlib.sha256(display.tobytes()).hexdigest()
    base = settings.upload_path / f"u{user.id}"
    scan_path = base / f"{sha[:24]}_orig.png"
    try:
        _save_png(scan_path, display)
    except OSError as e:
        db.rollback()
        raise HTTPException(500, f"Upload failed while saving: {e}")
    scan = Scan(
        patient_id=patient.id, specialty=specialty_id, scan_type=scan_type,
        original_filename=(file.filename or "upload")[:255], stored_path=str(scan_path), file_sha256=sha,
    )
    db.add(scan)
    db.flush()

    analysis = Analysis(scan_id=scan.id, user_id=user.id, specialty=specialty_id, mode=mode, status="completed")
    db.add(analysis)
    db.flush()

    if mode == "demo":
        # Demo mode exercises validation + preprocessing only. It NEVER fabricates a diagnosis.
        import time
        t0 = time.perf_counter()
        _, resized = preprocess_for_model(img.rgb, 224)
        analysis.processing_ms = int((time.perf_counter() - t0) * 1000)
        analysis.error = "DEMO MODE: pipeline check only. No trained model is loaded, so no prediction was made."
    else:
        try:
            pred = model.predict(img.rgb)
            cam_full = cv2.resize(pred.cam, (display.shape[1], display.shape[0]), interpolation=cv2.INTER_CUBIC)
            heat, ov = overlay(display, cam_full)
            heat_path = base / f"{sha[:24]}_a{analysis.id}_heat.png"
            ov_path = base / f"{sha[:24]}_a{analysis.id}_overlay.png"
            _save_png(heat_path, heat)
            _save_png(ov_path, ov)
            analysis.predicted_class = pred.predicted_class
            analysis.is_abnormal = pred.is_abnormal
            analysis.confidence = pred.confidence
            analysis.probabilities = pred.probabilities
            analysis.model_architecture = pred.architecture
            analysis.model_version = pred.version
            analysis.processing_ms = pred.processing_ms
            analysis.heatmap_path = str(heat_path)
            analysis.gradcam_path = str(ov_path)
        except Exception as e:  # inference failure is recorded, not hidden
            analysis.status = "failed"
            analysis.error = f"Inference failed: {e}"
    db.commit()
    db.refresh(analysis)
    if analysis.status == "failed":
        raise HTTPException(500, analysis.error)
    return _to_out(analysis)


@router.get("", response_model=list[AnalysisOut])
def history(
    specialty: str | None = None,
    limit: int = 50,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = db.query(Analysis)
    if user.role != Role.administrator:
        q = q.filter(Analysis.user_id == user.id)
    if specialty:
        q = q.filter(Analysis.specialty == specialty)
    rows = q.order_by(Analysis.created_at.desc()).limit(min(max(limit, 1), 200)).all()
    return [_to_out(a) for a in rows]


@router.get("/{analysis_id}", response_model=AnalysisOut)
def get_analysis(analysis_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return _to_out(_get_owned(db, user, analysis_id))


@router.get("/{analysis_id}/image/{kind}")
def get_image(analysis_id: int, kind: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    a = _get_owned(db, user, analysis_id)
    path = {"original": a.scan.stored_path, "heatmap": a.heatmap_path, "overlay": a.gradcam_path}.get(kind)
    if kind not in ("original", "heatmap", "overlay"):
        raise HTTPException(404, "Unknown image kind")
    if not path or not Path(path).exists():
        raise HTTPException(404, "Image not available for this analysis")
    return FileResponse(path, media_type="image/png", headers={"Cache-Control": "private, max-age=300"})


@router.delete("/{analysis_id}", status_code=204)
def delete_analysis(analysis_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    a = _get_owned(db, user, analysis_id)
    for p in (a.heatmap_path, a.gradcam_path):
        if p:
            Path(p).unlink(missing_ok=True)
    for r in a.reports:
        Path(r.pdf_path).unlink(missing_ok=True)
        db.delete(r)
    scan = a.scan
    db.delete(a)
    db.flush()
    if not scan.analyses:
        Path(scan.stored_path).unlink(missing_ok=True)
        db.delete(scan)
    db.commit()
    return None
