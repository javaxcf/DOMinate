"""Session management API routes."""

from __future__ import annotations

import csv
import io
import json
import logging
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, field_validator
from sqlalchemy.ext.asyncio import AsyncSession

from server.core.session_manager import SessionManager
from server.models import get_db

logger = logging.getLogger(__name__)

router = APIRouter(tags=["sessions"])

session_manager = SessionManager()


class SessionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    ip: str
    user_agent: str
    fingerprint: dict
    vector: str
    status: str
    first_seen: datetime
    last_seen: datetime
    metadata_: dict | None = None

    @field_validator("metadata_", mode="before")
    @classmethod
    def strip_secrets(cls, v: dict | None) -> dict | None:
        if isinstance(v, dict):
            v = {k: val for k, val in v.items() if k != "session_key"}
        return v


class BulkRemoveRequest(BaseModel):
    session_ids: list[str]


class SessionListResponse(BaseModel):
    sessions: list[SessionResponse]
    total: int


@router.get("/sessions", response_model=SessionListResponse)
async def list_sessions(
    status: Optional[str] = Query(None, description="Filter by session status"),
    db: AsyncSession = Depends(get_db),
) -> SessionListResponse:
    """List all active hook sessions, optionally filtered by status."""
    try:
        sessions = await session_manager.list_sessions(db, status=status)
        return SessionListResponse(
            sessions=[SessionResponse.model_validate(s) for s in sessions],
            total=len(sessions),
        )
    except Exception as exc:
        logger.exception("Failed to list sessions")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/sessions/connected")
async def list_connected_sessions():
    """List session IDs with active WebSocket connections."""
    from server.core.ws_handler import ws_handler
    return {"connected": list(ws_handler.connections.keys()), "count": len(ws_handler.connections)}


@router.get("/sessions/export")
async def export_sessions(
    format: str = Query("json", description="Export format: json or csv"),
    status: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """Export all sessions as JSON or CSV download."""
    sessions = await session_manager.list_sessions(db, status=status)

    items = []
    for s in sessions:
        items.append({
            "id": s.id,
            "ip": s.ip,
            "user_agent": s.user_agent,
            "fingerprint": json.dumps(s.fingerprint) if isinstance(s.fingerprint, dict) else str(s.fingerprint),
            "vector": s.vector,
            "status": s.status,
            "first_seen": s.first_seen.isoformat() if s.first_seen else "",
            "last_seen": s.last_seen.isoformat() if s.last_seen else "",
        })

    if format == "csv":
        buf = io.StringIO()
        writer = csv.DictWriter(buf, fieldnames=["id", "ip", "user_agent", "fingerprint", "vector", "status", "first_seen", "last_seen"])
        writer.writeheader()
        writer.writerows(items)
        return Response(
            content=buf.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=sessions_export.csv"},
        )

    return Response(
        content=json.dumps(items, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": "attachment; filename=sessions_export.json"},
    )


@router.get("/sessions/{session_id}", response_model=SessionResponse)
async def get_session(
    session_id: str,
    db: AsyncSession = Depends(get_db),
) -> SessionResponse:
    """Retrieve a single session by ID."""
    session = await session_manager.get_session(db, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail=f"Session {session_id} not found")
    return SessionResponse.model_validate(session)


@router.delete("/sessions/{session_id}", status_code=200)
async def kill_session(
    session_id: str,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Kill a session and send a kill command if the hook is still connected."""
    session = await session_manager.get_session(db, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail=f"Session {session_id} not found")

    from server.core.ws_handler import ws_handler

    if session_id in ws_handler.connections:
        try:
            await ws_handler.send_kill(session_id)
        except Exception:
            logger.warning("Failed to send kill to session %s over WebSocket", session_id)

    await session_manager.kill_session(db, session_id)
    logger.info("Session %s killed", session_id)
    return {"detail": f"Session {session_id} killed"}


@router.delete("/sessions/{session_id}/remove", status_code=200)
async def remove_session(
    session_id: str,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Permanently delete a session and all its tasks/loot from the database."""
    from server.core.ws_handler import ws_handler

    if session_id in ws_handler.connections:
        try:
            await ws_handler.send_kill(session_id)
        except Exception:
            pass

    deleted = await session_manager.delete_session(db, session_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Session {session_id} not found")
    return {"detail": f"Session {session_id} permanently removed"}


@router.post("/sessions/bulk-remove", status_code=200)
async def bulk_remove_sessions(
    body: BulkRemoveRequest,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Permanently delete multiple sessions and all their tasks/loot."""
    from server.core.ws_handler import ws_handler

    removed = 0
    for sid in body.session_ids:
        if sid in ws_handler.connections:
            try:
                await ws_handler.send_kill(sid)
            except Exception:
                pass
        if await session_manager.delete_session(db, sid):
            removed += 1

    logger.info("Bulk removed %d/%d sessions", removed, len(body.session_ids))
    return {"removed": removed, "total": len(body.session_ids)}
