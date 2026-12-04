"""
DOMinate C2 Task Queue

Manages the lifecycle of module-execution tasks dispatched to hooked browsers:
enqueue -> pending -> sent -> running -> completed | failed.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from server.models.task import Task

logger = logging.getLogger(__name__)


def _task_to_dict(t: Task) -> dict:
    """Serialize a Task ORM object to a plain dict."""
    return {
        "id": t.id,
        "session_id": t.session_id,
        "module_name": t.module_name,
        "args": t.args,
        "status": t.status,
        "result": t.result,
        "created_at": t.created_at,
        "completed_at": t.completed_at,
    }


class TaskQueue:
    """Stateless service -- each method receives an ``AsyncSession``."""

    async def enqueue(
        self,
        db: AsyncSession,
        session_id: str,
        module_name: str,
        args: dict | None = None,
    ) -> dict:
        """Create a new task with status ``pending``. Returns the task dict."""
        task = Task(
            session_id=session_id,
            module_name=module_name,
            args=args or {},
            status="pending",
        )
        db.add(task)
        await db.commit()
        await db.refresh(task)

        logger.info("Task %s enqueued for session %s (%s)", task.id, session_id, module_name)
        return _task_to_dict(task)

    async def get_pending(self, db: AsyncSession, session_id: str) -> list[dict]:
        """Return all ``pending`` tasks for *session_id*, ordered by creation time."""
        stmt = (
            select(Task)
            .where(Task.session_id == session_id, Task.status == "pending")
            .order_by(Task.created_at.asc())
        )
        result = await db.execute(stmt)
        return [_task_to_dict(t) for t in result.scalars().all()]

    async def get_tasks(
        self,
        db: AsyncSession,
        session_id: str,
        status: str | None = None,
    ) -> list[dict]:
        """Return all tasks for *session_id*, optionally filtered by *status*."""
        stmt = (
            select(Task)
            .where(Task.session_id == session_id)
            .order_by(Task.created_at.desc())
        )
        if status is not None:
            stmt = stmt.where(Task.status == status)
        result = await db.execute(stmt)
        return [_task_to_dict(t) for t in result.scalars().all()]

    async def mark_sent(self, db: AsyncSession, task_id: str) -> bool:
        """Transition task to ``sent``. Returns ``True`` if found."""
        stmt = (
            update(Task)
            .where(Task.id == task_id)
            .values(status="sent")
        )
        result = await db.execute(stmt)
        await db.commit()
        return result.rowcount > 0

    async def complete(self, db: AsyncSession, task_id: str, result_data: dict) -> bool:
        """Mark task ``completed`` with *result_data*. Returns ``True`` if found."""
        now = datetime.now(timezone.utc)
        stmt = (
            update(Task)
            .where(Task.id == task_id)
            .values(status="completed", result=result_data, completed_at=now)
        )
        result = await db.execute(stmt)
        await db.commit()
        if result.rowcount > 0:
            logger.info("Task %s completed", task_id)
            return True
        return False

    async def fail(self, db: AsyncSession, task_id: str, error: str) -> bool:
        """Mark task ``failed`` with an error message. Returns ``True`` if found."""
        now = datetime.now(timezone.utc)
        stmt = (
            update(Task)
            .where(Task.id == task_id)
            .values(status="failed", result={"error": error}, completed_at=now)
        )
        result = await db.execute(stmt)
        await db.commit()
        if result.rowcount > 0:
            logger.warning("Task %s failed: %s", task_id, error)
            return True
        return False

    async def reset_inflight(self, db: AsyncSession, session_id: str) -> int:
        """Reset ``sent``/``running`` tasks back to ``pending`` on disconnect."""
        stmt = (
            update(Task)
            .where(
                Task.session_id == session_id,
                Task.status.in_(["sent", "running"]),
            )
            .values(status="pending")
        )
        result = await db.execute(stmt)
        await db.commit()
        count = result.rowcount
        if count:
            logger.info("Reset %d inflight tasks to pending for session %s", count, session_id)
        return count

    async def cancel(self, db: AsyncSession, task_id: str) -> dict | None:
        """Mark task ``cancelled`` and return its dict (None if not found)."""
        stmt = select(Task).where(Task.id == task_id)
        result = await db.execute(stmt)
        task = result.scalar_one_or_none()
        if not task:
            return None
        now = datetime.now(timezone.utc)
        task.status = "cancelled"
        task.completed_at = now
        await db.commit()
        await db.refresh(task)
        logger.info("Task %s cancelled", task_id)
        return _task_to_dict(task)
