from fastapi import APIRouter, Depends, HTTPException

from .. import registry
from ..deps import get_current_user
from ..models import User

router = APIRouter(prefix="/api/specialties", tags=["specialties"])


@router.get("")
def list_specialties():
    """Public: powers the landing page and workspace. Status reflects whether a trained model exists."""
    return [registry.describe(s) for s in registry.SPECIALTIES.values()]


@router.get("/{spec_id}")
def get_specialty(spec_id: str):
    spec = registry.SPECIALTIES.get(spec_id)
    if not spec:
        raise HTTPException(404, "Unknown specialty")
    return registry.describe(spec)


@router.get("/{spec_id}/health")
def specialty_health(spec_id: str, _: User = Depends(get_current_user)):
    """Actually attempts to load the model so failures are visible before a user uploads."""
    from ..ai.inference import ModelLoadError, ModelUnavailableError, get_model

    if spec_id not in registry.SPECIALTIES:
        raise HTTPException(404, "Unknown specialty")
    try:
        m = get_model(spec_id)
        return {"status": "ready", "architecture": m.arch, "version": m.version, "device": str(m.device)}
    except ModelUnavailableError:
        return {"status": "coming_soon"}
    except ModelLoadError as e:
        return {"status": "error", "detail": str(e)}
