"""
SQLAlchemy 2.0 async models package.

Defines the declarative base, async engine, session factory, and exposes
all ORM models for the DOMinate C2 server.
"""

from __future__ import annotations

from collections.abc import AsyncGenerator
from pathlib import Path

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from server.config import get_settings

# ---------------------------------------------------------------------------
# Declarative Base  (must be defined before model imports)
# ---------------------------------------------------------------------------


class Base(DeclarativeBase):
    """Shared declarative base for all ORM models."""

    pass


# ---------------------------------------------------------------------------
# Engine & session factory
# ---------------------------------------------------------------------------

_settings = get_settings()

# Ensure the data directory exists so SQLite can create the file.
_db_path = Path(_settings.DATABASE_URL.split("///", 1)[1])
_db_path.parent.mkdir(parents=True, exist_ok=True)

engine = create_async_engine(
    _settings.DATABASE_URL,
    echo=False,
    future=True,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)

# ---------------------------------------------------------------------------
# Model imports  (AFTER Base — avoids circular-import issues)
# ---------------------------------------------------------------------------

from server.models.session import Session  # noqa: E402
from server.models.task import Task  # noqa: E402
from server.models.loot import Loot  # noqa: E402
from server.models.user import User  # noqa: E402
from server.models.hooklet import Hooklet  # noqa: E402


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


async def _migrate_loot_nullable_session() -> None:
    """Make loot.session_id nullable if the table already exists with NOT NULL."""
    from sqlalchemy import text

    async with engine.begin() as conn:
        try:
            result = await conn.execute(text("PRAGMA table_info(loot)"))
            rows = result.fetchall()
        except Exception:
            return
        for row in rows:
            if row[1] == "session_id" and row[3] == 1:
                await conn.execute(text(
                    "CREATE TABLE loot_new ("
                    "id VARCHAR(36) NOT NULL PRIMARY KEY,"
                    "session_id VARCHAR(36) REFERENCES sessions(id) ON DELETE CASCADE,"
                    "category VARCHAR(50) NOT NULL,"
                    "data JSON NOT NULL,"
                    "source VARCHAR(100) NOT NULL,"
                    "created_at DATETIME)"
                ))
                await conn.execute(text("INSERT INTO loot_new SELECT * FROM loot"))
                await conn.execute(text("DROP TABLE loot"))
                await conn.execute(text("ALTER TABLE loot_new RENAME TO loot"))
                break


async def init_db() -> None:
    """Create all tables that do not yet exist."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await _migrate_loot_nullable_session()


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI / Starlette dependency that yields an async session."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


__all__ = [
    "Base",
    "engine",
    "AsyncSessionLocal",
    "Session",
    "Task",
    "Loot",
    "User",
    "Hooklet",
    "init_db",
    "get_db",
]
