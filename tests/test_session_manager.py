"""Tests for server/core/session_manager.py — session lifecycle."""

from __future__ import annotations

import pytest

from server.core.session_manager import SessionManager


@pytest.fixture
def sm():
    return SessionManager()


class TestSessionManager:
    """Session registration, heartbeat, and cleanup."""

    async def test_register_creates_session(self, db, sm):
        result = await sm.register(
            db,
            fingerprint={"ua": "test-browser"},
            ip="10.0.0.1",
            user_agent="TestBrowser/1.0",
            vector="xss",
        )
        assert "session_id" in result
        assert "session_key" in result
        assert len(result["session_key"]) > 0

    async def test_get_session_after_register(self, db, sm):
        reg = await sm.register(db, fingerprint={}, ip="1.2.3.4", user_agent="ua", vector="hook")
        session = await sm.get_session(db, reg["session_id"])
        assert session is not None
        assert session["ip"] == "1.2.3.4"
        assert session["status"] == "active"

    async def test_get_nonexistent_session(self, db, sm):
        session = await sm.get_session(db, "nonexistent-id")
        assert session is None

    async def test_heartbeat_updates_last_seen(self, db, sm):
        reg = await sm.register(db, fingerprint={}, ip="1.1.1.1", user_agent="ua", vector="ws")
        s_before = await sm.get_session(db, reg["session_id"])
        found = await sm.heartbeat(db, reg["session_id"])
        assert found is True
        s_after = await sm.get_session(db, reg["session_id"])
        assert s_after["last_seen"] >= s_before["last_seen"]

    async def test_heartbeat_nonexistent_returns_false(self, db, sm):
        found = await sm.heartbeat(db, "ghost")
        assert found is False

    async def test_kill_session(self, db, sm):
        reg = await sm.register(db, fingerprint={}, ip="1.1.1.1", user_agent="ua", vector="ws")
        killed = await sm.kill_session(db, reg["session_id"])
        assert killed is True
        session = await sm.get_session(db, reg["session_id"])
        assert session["status"] == "dead"

    async def test_kill_nonexistent(self, db, sm):
        killed = await sm.kill_session(db, "ghost")
        assert killed is False

    async def test_delete_session(self, db, sm):
        reg = await sm.register(db, fingerprint={}, ip="1.1.1.1", user_agent="ua", vector="ws")
        deleted = await sm.delete_session(db, reg["session_id"])
        assert deleted is True
        session = await sm.get_session(db, reg["session_id"])
        assert session is None

    async def test_list_sessions(self, db, sm):
        await sm.register(db, fingerprint={}, ip="1.1.1.1", user_agent="ua1", vector="ws")
        await sm.register(db, fingerprint={}, ip="2.2.2.2", user_agent="ua2", vector="xss")
        sessions = await sm.list_sessions(db)
        assert len(sessions) == 2

    async def test_list_sessions_filter_status(self, db, sm):
        reg = await sm.register(db, fingerprint={}, ip="1.1.1.1", user_agent="ua", vector="ws")
        await sm.register(db, fingerprint={}, ip="2.2.2.2", user_agent="ua2", vector="xss")
        await sm.kill_session(db, reg["session_id"])
        active = await sm.list_sessions(db, status="active")
        dead = await sm.list_sessions(db, status="dead")
        assert len(active) == 1
        assert len(dead) == 1

    async def test_cleanup_stale(self, db, sm):
        await sm.register(db, fingerprint={}, ip="1.1.1.1", user_agent="ua", vector="ws")
        count = await sm.cleanup_stale(db, timeout_seconds=0)
        assert count == 1
        sessions = await sm.list_sessions(db, status="inactive")
        assert len(sessions) == 1
