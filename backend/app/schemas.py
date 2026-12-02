from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from .models import Role


class RegisterIn(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=255)
    password: str = Field(min_length=10, max_length=128)
    # Administrator cannot be self-assigned.
    role: Role = Role.researcher

    @field_validator("role")
    @classmethod
    def no_self_admin(cls, v: Role) -> Role:
        if v == Role.administrator:
            raise ValueError("Administrator accounts cannot be self-registered")
        return v

    @field_validator("password")
    @classmethod
    def strong_password(cls, v: str) -> str:
        if not (any(c.isalpha() for c in v) and any(c.isdigit() for c in v)):
            raise ValueError("Password must contain letters and digits")
        return v


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: EmailStr
    full_name: str
    role: Role
    created_at: datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class AnalysisOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    specialty: str
    mode: str
    status: str
    patient_id: str | None = None
    predicted_class: str | None
    is_abnormal: bool | None
    confidence: float | None
    probabilities: dict | None
    model_architecture: str | None
    model_version: str | None
    processing_ms: int | None
    error: str | None
    created_at: datetime
    has_gradcam: bool = False
    disclaimer: str = (
        "Results are intended for research and decision-support purposes only and are not "
        "a replacement for professional medical diagnosis."
    )
