"""Loot retrieval API routes."""

from __future__ import annotations

import csv
import io
import json
import logging
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from server.models import get_db
from server.models.loot import Loot

logger = logging.getLogger(__name__)

router = APIRouter(tags=["loot"])


class LootResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    session_id: str | None
    category: str
    data: dict
    source: str
    created_at: datetime


class LootListResponse(BaseModel):
    items: list[LootResponse]
    total: int


@router.get("/loot", response_model=LootListResponse)
async def list_loot(
    category: Optional[str] = Query(None, description="Filter by loot category"),
    limit: int = Query(100, ge=1, le=1000, description="Maximum items to return"),
    offset: int = Query(0, ge=0, description="Pagination offset"),
    db: AsyncSession = Depends(get_db),
) -> LootListResponse:
    """List all collected loot with optional category filter and pagination."""
    try:
        stmt = select(Loot).order_by(Loot.created_at.desc())
        count_stmt = select(func.count(Loot.id))

        if category is not None:
            stmt = stmt.where(Loot.category == category)
            count_stmt = count_stmt.where(Loot.category == category)

        count_result = await db.execute(count_stmt)
        total = count_result.scalar() or 0

        stmt = stmt.limit(limit).offset(offset)
        result = await db.execute(stmt)
        rows = result.scalars().all()

        return LootListResponse(
            items=[LootResponse.model_validate(r) for r in rows],
            total=total,
        )
    except Exception as exc:
        logger.exception("Failed to list loot")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/loot/search", response_model=LootListResponse)
async def search_loot(
    category: Optional[str] = Query(None, description="Filter by category"),
    session_id: Optional[str] = Query(None, description="Filter by session ID"),
    start_date: Optional[datetime] = Query(None, description="Start of date range (ISO 8601)"),
    end_date: Optional[datetime] = Query(None, description="End of date range (ISO 8601)"),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> LootListResponse:
    """Search loot with flexible filters including date range."""
    try:
        stmt = select(Loot).order_by(Loot.created_at.desc())
        count_stmt = select(func.count(Loot.id))

        filters = []
        if category is not None:
            filters.append(Loot.category == category)
        if session_id is not None:
            filters.append(Loot.session_id == session_id)
        if start_date is not None:
            filters.append(Loot.created_at >= start_date)
        if end_date is not None:
            filters.append(Loot.created_at <= end_date)

        for f in filters:
            stmt = stmt.where(f)
            count_stmt = count_stmt.where(f)

        count_result = await db.execute(count_stmt)
        total = count_result.scalar() or 0

        stmt = stmt.limit(limit).offset(offset)
        result = await db.execute(stmt)
        rows = result.scalars().all()

        return LootListResponse(
            items=[LootResponse.model_validate(r) for r in rows],
            total=total,
        )
    except Exception as exc:
        logger.exception("Failed to search loot")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/loot/export")
async def export_loot(
    format: str = Query("json", description="Export format: json or csv"),
    category: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """Export all loot as JSON or CSV download."""
    stmt = select(Loot).order_by(Loot.created_at.desc())
    if category:
        stmt = stmt.where(Loot.category == category)

    result = await db.execute(stmt)
    rows = result.scalars().all()

    items = []
    for r in rows:
        items.append({
            "id": r.id,
            "session_id": r.session_id,
            "category": r.category,
            "data": r.data if isinstance(r.data, (str, int, float)) else json.dumps(r.data),
            "source": r.source,
            "created_at": r.created_at.isoformat() if r.created_at else "",
        })

    if format == "csv":
        buf = io.StringIO()
        writer = csv.DictWriter(buf, fieldnames=["id", "session_id", "category", "data", "source", "created_at"])
        writer.writeheader()
        writer.writerows(items)
        return Response(
            content=buf.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=loot_export.csv"},
        )

    return Response(
        content=json.dumps(items, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": "attachment; filename=loot_export.json"},
    )


class BulkDeleteRequest(BaseModel):
    ids: list[str]


@router.delete("/loot")
async def clear_loot(
    category: Optional[str] = Query(None, description="Only delete loot of this category"),
    db: AsyncSession = Depends(get_db),
):
    """Delete all loot, optionally filtered by category."""
    try:
        from sqlalchemy import delete as sql_delete

        stmt = sql_delete(Loot)
        if category is not None:
            stmt = stmt.where(Loot.category == category)

        result = await db.execute(stmt)
        await db.commit()
        deleted = result.rowcount
        logger.info("Cleared %d loot entries (category=%s)", deleted, category)
        return {"deleted": deleted}
    except Exception as exc:
        logger.exception("Failed to clear loot")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/loot/bulk-delete")
async def bulk_delete_loot(
    body: BulkDeleteRequest,
    db: AsyncSession = Depends(get_db),
):
    """Delete specific loot entries by ID."""
    try:
        from sqlalchemy import delete as sql_delete

        if not body.ids:
            return {"deleted": 0}

        stmt = sql_delete(Loot).where(Loot.id.in_(body.ids))
        result = await db.execute(stmt)
        await db.commit()
        deleted = result.rowcount
        logger.info("Bulk-deleted %d loot entries", deleted)
        return {"deleted": deleted}
    except Exception as exc:
        logger.exception("Failed to bulk-delete loot")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/loot/{session_id}", response_model=LootListResponse)
async def list_session_loot(
    session_id: str,
    category: Optional[str] = Query(None, description="Filter by category"),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> LootListResponse:
    """List all loot collected from a specific session."""
    try:
        stmt = (
            select(Loot)
            .where(Loot.session_id == session_id)
            .order_by(Loot.created_at.desc())
        )
        count_stmt = select(func.count(Loot.id)).where(Loot.session_id == session_id)

        if category is not None:
            stmt = stmt.where(Loot.category == category)
            count_stmt = count_stmt.where(Loot.category == category)

        count_result = await db.execute(count_stmt)
        total = count_result.scalar() or 0

        stmt = stmt.limit(limit).offset(offset)
        result = await db.execute(stmt)
        rows = result.scalars().all()

        return LootListResponse(
            items=[LootResponse.model_validate(r) for r in rows],
            total=total,
        )
    except Exception as exc:
        logger.exception("Failed to list loot for session %s", session_id)
        raise HTTPException(status_code=500, detail=str(exc)) from exc
