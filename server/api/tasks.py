"""Task management API routes."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy.ext.asyncio import AsyncSession

from server.core.task_queue import TaskQueue
from server.models import get_db

logger = logging.getLogger(__name__)

router = APIRouter(tags=["tasks"])

task_queue = TaskQueue()


class TaskCreate(BaseModel):
    module_name: str
    args: dict = {}


class TaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    session_id: str
    module_name: str
    args: dict
    status: str
    result: Any = None
    created_at: datetime
    completed_at: datetime | None = None


@router.post("/sessions/{session_id}/tasks", response_model=TaskResponse, status_code=201)
async def create_task(
    session_id: str,
    body: TaskCreate,
    db: AsyncSession = Depends(get_db),
) -> TaskResponse:
    """Create and enqueue a new task for a session.

    If the session has an active WebSocket connection, the task is pushed
    to the hook immediately.
    """
    try:
        task = await task_queue.enqueue(
            db,
            session_id=session_id,
            module_name=body.module_name,
            args=body.args,
        )
    except Exception as exc:
        logger.exception("Failed to enqueue task for session %s", session_id)
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    from server.core.ws_handler import ws_handler

    if session_id in ws_handler.connections:
        try:
            await ws_handler.send_task(session_id, task)
            logger.info("Task %s sent immediately to session %s via WS", task["id"], session_id)
        except Exception:
            logger.exception(
                "Task %s enqueued but could not be sent to session %s",
                task["id"], session_id,
            )
    else:
        from server.api.hook_comms import _http_keys, _sse_queues, _push_sse
        if session_id in _http_keys:
            logger.info(
                "Task %s queued for session %s (HTTP alt-comms — will be delivered on next poll/SSE)",
                task["id"], session_id,
            )
            if session_id in _sse_queues:
                import json
                from server.core.crypto import encrypt
                from server.api.hook_comms import _build_task_payload
                payload = _build_task_payload(task)
                enc = encrypt(json.dumps(payload), _http_keys[session_id])
                await _push_sse(session_id, enc)
        else:
            logger.warning(
                "Task %s created but session %s has no active connection (task stays pending until hook reconnects)",
                task["id"], session_id,
            )

    return TaskResponse.model_validate(task)


@router.post("/sessions/{session_id}/tasks/{task_id}/stop", response_model=TaskResponse)
async def stop_task(
    session_id: str,
    task_id: str,
    db: AsyncSession = Depends(get_db),
) -> TaskResponse:
    """Stop a running/sent/pending task and send stop_module to the hook."""
    task = await task_queue.cancel(db, task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    from server.core.ws_handler import ws_handler

    if session_id in ws_handler.connections:
        try:
            stop_msg = {"type": "stop_module", "moduleId": task["module_name"]}
            encrypted = ws_handler._encrypt_message(session_id, stop_msg)
            await ws_handler.connections[session_id].send_text(encrypted)
            logger.info("Stop command sent for module %s on session %s", task["module_name"], session_id)
        except Exception:
            logger.warning("Could not send stop command to session %s", session_id)

    await ws_handler._notify_panels({
        "type": "task_complete",
        "task_id": task_id,
        "session_id": session_id,
        "success": False,
    })

    return TaskResponse.model_validate(task)


@router.get("/sessions/{session_id}/tasks", response_model=list[TaskResponse])
async def list_tasks(
    session_id: str,
    status: Optional[str] = Query(None, description="Filter tasks by status"),
    db: AsyncSession = Depends(get_db),
) -> list[TaskResponse]:
    """List all tasks for a given session, optionally filtered by status."""
    try:
        tasks = await task_queue.get_tasks(db, session_id=session_id, status=status)
        return [TaskResponse.model_validate(t) for t in tasks]
    except Exception as exc:
        logger.exception("Failed to list tasks for session %s", session_id)
        raise HTTPException(status_code=500, detail=str(exc)) from exc
