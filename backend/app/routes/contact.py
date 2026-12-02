from fastapi import APIRouter, Depends
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ContactMessage

router = APIRouter(prefix="/api/contact", tags=["contact"])


class ContactIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    email: EmailStr
    message: str = Field(min_length=10, max_length=5000)


@router.post("", status_code=201)
def submit(body: ContactIn, db: Session = Depends(get_db)):
    """Stored in the database for the team to review (no email service is configured)."""
    db.add(ContactMessage(name=body.name.strip(), email=body.email, message=body.message.strip()))
    db.commit()
    return {"ok": True}
