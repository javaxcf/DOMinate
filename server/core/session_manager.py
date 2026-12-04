"""
DOMinate C2 Session Manager

Manages hooked browser sessions: registration, heartbeat, enumeration,
termination, and stale-session cleanup.
"""

from __future__ import annotations

import base64
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from server.core.crypto import generate_session_key, compute_resume_token
from server.models import AsyncSessionLocal
from server.models.session import Session

logger = logging.getLogger(__name__)


def _session_to_dict(s: Session) -> dict:
    """Serialize a Session ORM object to a plain dict."""
    return {
        "id": s.id,
        "ip": s.ip,
        "user_agent": s.user_agent,
        "fingerprint": s.fingerprint,
        "vector": s.vector,
        "status": s.status,
        "first_seen": s.first_seen,
        "last_seen": s.last_seen,
        "metadata_": s.metadata_,
    }


class SessionManager:
    """Stateless service -- each method receives an ``AsyncSession``."""

    async def register(
        self,
        db: AsyncSession,
        fingerprint: dict,
        ip: str,
        user_agent: str,
        vector: str,
    ) -> dict:
        """Create a new hooked-browser session.

        Returns ``{"session_id": str, "session_key": str}`` where
        *session_key* is the base64-encoded AES-256 key for this session.
        """
        key = generate_session_key()
        key_b64 = base64.b64encode(key).decode("ascii")

        now = datetime.now(timezone.utc)
        session = Session(
            ip=ip,
            user_agent=user_agent,
            fingerprint=fingerprint,
            vector=vector,
            status="active",
            first_seen=now,
            last_seen=now,
            metadata_={"session_key": key_b64},
        )
        db.add(session)
        await db.commit()
        await db.refresh(session)

        resume_token = compute_resume_token(session.id, key)

        logger.info("Registered session %s from %s (%s)", session.id, ip, vector)
        return {"session_id": session.id, "session_key": key_b64, "resume_token": resume_token}

    async def heartbeat(self, db: AsyncSession, session_id: str) -> bool:
        """Touch *last_seen* for the given session. Returns ``True`` if found."""
        stmt = (
            update(Session)
            .where(Session.id == session_id)
            .values(last_seen=datetime.now(timezone.utc))
        )
        result = await db.execute(stmt)
        await db.commit()
        return result.rowcount > 0

    async def get_session(self, db: AsyncSession, session_id: str) -> dict | None:
        """Return session info as a dict, or ``None`` if not found."""
        stmt = select(Session).where(Session.id == session_id)
        result = await db.execute(stmt)
        session = result.scalar_one_or_none()
        if session is None:
            return None
        return _session_to_dict(session)

    async def list_sessions(
        self,
        db: AsyncSession,
        status: str | None = None,
    ) -> list[dict]:
        """List sessions, optionally filtered by *status*."""
        stmt = select(Session).order_by(Session.last_seen.desc())
        if status is not None:
            stmt = stmt.where(Session.status == status)
        result = await db.execute(stmt)
        return [_session_to_dict(s) for s in result.scalars().all()]

    async def kill_session(self, db: AsyncSession, session_id: str) -> bool:
        """Mark a session as ``dead``. Returns ``True`` if found."""
        stmt = (
            update(Session)
            .where(Session.id == session_id)
            .values(status="dead", last_seen=datetime.now(timezone.utc))
        )
        result = await db.execute(stmt)
        await db.commit()
        if result.rowcount > 0:
            logger.info("Session %s marked dead", session_id)
            return True
        return False

    async def delete_session(self, db: AsyncSession, session_id: str) -> bool:
        """Permanently delete a session and its associated tasks/loot."""
        stmt = select(Session).where(Session.id == session_id)
        result = await db.execute(stmt)
        session = result.scalar_one_or_none()
        if session is None:
            return False
        await db.delete(session)
        await db.commit()
        logger.info("Session %s permanently deleted", session_id)
        return True

    async def cleanup_stale(
        self,
        db: AsyncSession,
        timeout_seconds: int = 300,
    ) -> int:
        """Mark active sessions with no heartbeat for *timeout_seconds* as inactive.

        Returns the number of sessions transitioned.
        """
        cutoff = datetime.now(timezone.utc) - timedelta(seconds=timeout_seconds)
        stmt = (
            update(Session)
            .where(Session.status == "active", Session.last_seen < cutoff)
            .values(status="inactive")
        )
        result = await db.execute(stmt)
        await db.commit()
        count = result.rowcount
        if count:
            logger.info("Marked %d stale sessions as inactive", count)
        return count
