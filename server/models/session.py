"""
Session model — represents a hooked browser connection.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import TYPE_CHECKING
from uuid import uuid4

from sqlalchemy import DateTime, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from server.models import Base

if TYPE_CHECKING:
    from server.models.task import Task
    from server.models.loot import Loot


class Session(Base):
    """A hooked browser session."""

    __tablename__ = "sessions"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid4())
    )
    ip: Mapped[str] = mapped_column(String(45))
    user_agent: Mapped[str] = mapped_column(Text)
    fingerprint: Mapped[dict] = mapped_column(JSON, default=dict)
    vector: Mapped[str] = mapped_column(String(50))
    status: Mapped[str] = mapped_column(String(20), default="active")
    first_seen: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))
    last_seen: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc)
    )
    metadata_: Mapped[dict] = mapped_column("metadata", JSON, default=dict)

    # --- Relationships ---
    tasks: Mapped[list[Task]] = relationship(
        "Task", back_populates="session", cascade="all, delete-orphan", lazy="selectin"
    )
    loot: Mapped[list[Loot]] = relationship(
        "Loot", back_populates="session", cascade="all, delete-orphan", lazy="selectin"
    )

    def __repr__(self) -> str:
        return f"<Session id={self.id!r} ip={self.ip!r} status={self.status!r}>"
