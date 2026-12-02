from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from .. import registry
from ..database import get_db
from ..deps import get_current_user
from ..models import Analysis, Role, User

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/summary")
def summary(days: int = 30, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """All numbers are computed from stored analyses. Demo-mode runs make no prediction and are
    excluded from normal/abnormal counts."""
    q = db.query(Analysis).filter(Analysis.status == "completed")
    if user.role != Role.administrator:
        q = q.filter(Analysis.user_id == user.id)
    rows = q.order_by(Analysis.created_at.desc()).all()
    predicted = [a for a in rows if a.mode == "model"]

    since = datetime.now(timezone.utc) - timedelta(days=max(1, min(days, 365)))
    activity: dict[str, int] = defaultdict(int)
    for a in predicted:
        ts = a.created_at if a.created_at.tzinfo else a.created_at.replace(tzinfo=timezone.utc)
        if ts >= since:
            activity[ts.date().isoformat()] += 1

    by_spec = Counter(a.specialty for a in predicted)
    abnormal_by_spec = Counter(a.specialty for a in predicted if a.is_abnormal)
    avg_ms = (sum(a.processing_ms or 0 for a in predicted) / len(predicted)) if predicted else None
    avg_conf: dict[str, float] = {}
    for sid in by_spec:
        confs = [a.confidence for a in predicted if a.specialty == sid and a.confidence is not None]
        if confs:
            avg_conf[sid] = sum(confs) / len(confs)

    return {
        "total_scans": len(predicted),
        "demo_runs": len(rows) - len(predicted),
        "normal": sum(1 for a in predicted if a.is_abnormal is False),
        "abnormal": sum(1 for a in predicted if a.is_abnormal),
        "avg_processing_ms": avg_ms,
        "specialty_distribution": [
            {"specialty": registry.SPECIALTIES[s].title, "id": s, "count": c, "abnormal": abnormal_by_spec.get(s, 0)}
            for s, c in by_spec.items()
        ],
        "activity": [{"date": d, "count": c} for d, c in sorted(activity.items())],
        "avg_confidence_by_specialty": [
            {"id": s, "specialty": registry.SPECIALTIES[s].title, "avg_confidence": v} for s, v in avg_conf.items()
        ],
        # Only real, measured held-out test metrics written by training/evaluate - never invented.
        "model_status": [
            {
                "id": s.id,
                "title": s.title,
                "status": registry.specialty_status(s.id),
                "architecture": registry.describe(s)["architecture"],
                "version": registry.describe(s)["version"],
                "test_metrics": registry.describe(s)["metrics"],
            }
            for s in registry.SPECIALTIES.values()
        ],
        "recent": [
            {
                "id": a.id,
                "specialty": a.specialty,
                "patient_id": a.scan.patient.pseudo_id,
                "predicted_class": a.predicted_class,
                "confidence": a.confidence,
                "mode": a.mode,
                "created_at": a.created_at.isoformat(),
            }
            for a in rows[:10]
        ],
    }
