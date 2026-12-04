"""Tests for server/core/task_queue.py — task lifecycle."""

from __future__ import annotations

import pytest

from server.core.session_manager import SessionManager
from server.core.task_queue import TaskQueue


@pytest.fixture
def tq():
    return TaskQueue()


@pytest.fixture
def sm():
    return SessionManager()


@pytest.fixture
async def session_id(db, sm):
    """Create a session and return its ID."""
    reg = await sm.register(db, fingerprint={}, ip="1.1.1.1", user_agent="ua", vector="ws")
    return reg["session_id"]


class TestTaskQueue:
    """Task enqueue, status transitions, and retrieval."""

    async def test_enqueue_creates_pending_task(self, db, tq, session_id):
        task = await tq.enqueue(db, session_id, "recon/fingerprint", args={"deep": True})
        assert task["status"] == "pending"
        assert task["module_name"] == "recon/fingerprint"
        assert task["args"] == {"deep": True}
        assert task["session_id"] == session_id

    async def test_get_pending(self, db, tq, session_id):
        await tq.enqueue(db, session_id, "recon/fingerprint")
        await tq.enqueue(db, session_id, "creds/keylogger")
        pending = await tq.get_pending(db, session_id)
        assert len(pending) == 2

    async def test_mark_sent(self, db, tq, session_id):
        task = await tq.enqueue(db, session_id, "recon/fingerprint")
        success = await tq.mark_sent(db, task["id"])
        assert success is True
        pending = await tq.get_pending(db, session_id)
        assert len(pending) == 0

    async def test_complete_task(self, db, tq, session_id):
        task = await tq.enqueue(db, session_id, "recon/fingerprint")
        result_data = {"ua": "Chrome/120", "cores": 8}
        success = await tq.complete(db, task["id"], result_data)
        assert success is True
        tasks = await tq.get_tasks(db, session_id, status="completed")
        assert len(tasks) == 1
        assert tasks[0]["result"] == result_data

    async def test_fail_task(self, db, tq, session_id):
        task = await tq.enqueue(db, session_id, "recon/fingerprint")
        success = await tq.fail(db, task["id"], "Module timed out")
        assert success is True
        tasks = await tq.get_tasks(db, session_id, status="failed")
        assert len(tasks) == 1
        assert tasks[0]["result"]["error"] == "Module timed out"

    async def test_get_tasks_all(self, db, tq, session_id):
        t1 = await tq.enqueue(db, session_id, "mod_a")
        t2 = await tq.enqueue(db, session_id, "mod_b")
        await tq.complete(db, t1["id"], {"ok": True})
        await tq.fail(db, t2["id"], "error")
        all_tasks = await tq.get_tasks(db, session_id)
        assert len(all_tasks) == 2

    async def test_complete_nonexistent(self, db, tq):
        success = await tq.complete(db, "ghost-task-id", {})
        assert success is False

    async def test_fail_nonexistent(self, db, tq):
        success = await tq.fail(db, "ghost-task-id", "err")
        assert success is False

    async def test_mark_sent_nonexistent(self, db, tq):
        success = await tq.mark_sent(db, "ghost-task-id")
        assert success is False
