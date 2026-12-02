from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..models import Analysis, Report, Role, User
from ..reports import build_report

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("/{analysis_id}/pdf")
def download_report(analysis_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    a = db.get(Analysis, analysis_id)
    if not a or (a.user_id != user.id and user.role != Role.administrator):
        raise HTTPException(404, "Analysis not found")
    if a.status != "completed":
        raise HTTPException(409, "Cannot report on a failed analysis")
    out = settings.upload_path / f"u{a.user_id}" / "reports" / f"report_{a.id}.pdf"
    try:
        build_report(a, out)
    except Exception as e:
        raise HTTPException(500, f"Report generation failed: {e}")
    if not any(r.pdf_path == str(out) for r in a.reports):
        db.add(Report(analysis_id=a.id, pdf_path=str(out)))
        db.commit()
    return FileResponse(Path(out), media_type="application/pdf", filename=f"MedVision_Report_{a.id:06d}.pdf")
