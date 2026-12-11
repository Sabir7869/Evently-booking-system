from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.event import ensure_utc

ApplicationStatus = Literal["PENDING", "APPROVED", "REJECTED"]


def _strip_non_blank(value: str, field_label: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_label} cannot be blank")
    return cleaned


class OrganizerApplicationCreate(BaseModel):
    organization_name: str = Field(..., min_length=1, max_length=255)
    event_type: str = Field(..., min_length=1, max_length=100)
    experience_description: str = Field(..., min_length=1, max_length=4000)

    @field_validator("organization_name")
    @classmethod
    def validate_organization_name(cls, value: str) -> str:
        return _strip_non_blank(value, "Organization name")

    @field_validator("event_type")
    @classmethod
    def validate_event_type(cls, value: str) -> str:
        return _strip_non_blank(value, "Event type")

    @field_validator("experience_description")
    @classmethod
    def validate_experience_description(cls, value: str) -> str:
        return _strip_non_blank(value, "Experience description")


class OrganizerApplicationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    organization_name: str
    event_type: str
    experience_description: str
    status: str
    submitted_at: datetime
    reviewed_at: datetime | None
    reviewed_by: int | None

    @field_validator("submitted_at")
    @classmethod
    def normalize_submitted_at(cls, value: datetime) -> datetime:
        return ensure_utc(value)

    @field_validator("reviewed_at")
    @classmethod
    def normalize_reviewed_at(cls, value: datetime | None) -> datetime | None:
        return ensure_utc(value) if value is not None else None


class AdminOrganizerApplicationResponse(OrganizerApplicationResponse):
    applicant_name: str
    applicant_email: str


class OrganizerSummaryResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str
    created_at: datetime
    organization_name: str | None = None
    event_type: str | None = None
    approved_at: datetime | None = None

    @field_validator("created_at")
    @classmethod
    def normalize_created_at(cls, value: datetime) -> datetime:
        return ensure_utc(value)

    @field_validator("approved_at")
    @classmethod
    def normalize_approved_at(cls, value: datetime | None) -> datetime | None:
        return ensure_utc(value) if value is not None else None


class OrganizerRevokeResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str
    message: str
