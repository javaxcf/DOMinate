"""
Loot model — captured data exfiltrated from hooked browsers.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import TYPE_CHECKING
from uuid import uuid4

from sqlalchemy import DateTime, ForeignKey, JSON, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from server.models import Base

if TYPE_CHECKING:
    from server.models.session import Session


class Loot(Base):
    """A piece of captured data (cookie, credential, screenshot, etc.)."""

    __tablename__ = "loot"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid4())
    )
    session_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=True
    )
    category: Mapped[str] = mapped_column(String(50))
    data: Mapped[dict] = mapped_column(JSON)
    source: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))

    # --- Relationships ---
    session: Mapped[Session | None] = relationship("Session", back_populates="loot")

    def __repr__(self) -> str:
        return (
            f"<Loot id={self.id!r} category={self.category!r} "
            f"source={self.source!r}>"
        )
