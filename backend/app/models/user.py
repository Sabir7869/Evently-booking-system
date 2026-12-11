from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.booking import Booking
    from app.models.event import Event
    from app.models.organizer_application import OrganizerApplication


class User(Base):
    """Registered user account."""

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "role IN ('USER', 'ORGANIZER', 'ADMIN')",
            name="ck_users_role_valid",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(50), default="USER", nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    bookings: Mapped[list["Booking"]] = relationship("Booking", back_populates="user")
    created_events: Mapped[list["Event"]] = relationship(
        "Event", back_populates="creator"
    )
    organizer_applications: Mapped[list["OrganizerApplication"]] = relationship(
        "OrganizerApplication",
        back_populates="applicant",
        foreign_keys="OrganizerApplication.user_id",
    )
    reviewed_applications: Mapped[list["OrganizerApplication"]] = relationship(
        "OrganizerApplication",
        back_populates="reviewer",
        foreign_keys="OrganizerApplication.reviewed_by",
    )
