"""
Hooklet model — a compiled JS payload bundle (hook.js + selected modules).
Like phishlets in Evilginx: each hooklet is a self-contained payload
with specific capabilities baked in, ready to be delivered.

Supports two modes:
  - "compiled": standalone JS bundle (hook.js + modules)
  - "proxy": reverse proxy that injects hook into real site responses
"""

from __future__ import annotations

from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import DateTime, JSON, String, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column

from server.models import Base


class Hooklet(Base):
    __tablename__ = "hooklets"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid4())
    )
    name: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(String(255), default="")
    type: Mapped[str] = mapped_column(String(20), default="compiled")
    modules: Mapped[dict] = mapped_column(JSON, default=list)
    obfuscation: Mapped[int] = mapped_column(Integer, default=1)

    status: Mapped[str] = mapped_column(String(20), default="draft")
    payload_path: Mapped[str] = mapped_column(String(500), default="")
    payload_size: Mapped[int] = mapped_column(Integer, default=0)
    payload_hash: Mapped[str] = mapped_column(String(64), default="")

    persistence: Mapped[list | None] = mapped_column(JSON, nullable=True)
    alt_comms: Mapped[str | None] = mapped_column(String(30), nullable=True)

    config: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    target_domains: Mapped[list | None] = mapped_column(JSON, nullable=True)
    phishing_domain: Mapped[str] = mapped_column(String(255), default="")
    port: Mapped[int | None] = mapped_column(Integer, nullable=True)

    sessions_hooked: Mapped[int] = mapped_column(Integer, default=0)
    creds_captured: Mapped[int] = mapped_column(Integer, default=0)
    tokens_captured: Mapped[int] = mapped_column(Integer, default=0)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))
    compiled_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    deployed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    def __repr__(self) -> str:
        return f"<Hooklet id={self.id!r} name={self.name!r} type={self.type!r} status={self.status!r}>"
