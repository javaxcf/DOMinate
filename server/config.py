"""
DOMinate C2 Server Configuration

Pydantic-settings based configuration with environment variable support.
All environment variables use the DOM_ prefix (e.g., DOM_HOST, DOM_PORT).
"""

from __future__ import annotations

import os
import secrets
import stat
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings

# Project root: two levels up from this file (server/config.py -> project root)
PROJECT_ROOT = Path(__file__).resolve().parent.parent


def _load_or_create_secret() -> str:
    """Load secret key from file, generating on first run."""
    key_file = PROJECT_ROOT / "server" / "data" / ".secret_key"
    if key_file.exists():
        return key_file.read_text().strip()
    key = secrets.token_hex(32)
    key_file.parent.mkdir(parents=True, exist_ok=True)
    key_file.write_text(key)
    os.chmod(key_file, stat.S_IRUSR | stat.S_IWUSR)
    return key


class Settings(BaseSettings):
    """C2 Server settings with environment variable overrides."""

    # --- Network ---
    HOST: str = "0.0.0.0"
    PORT: int = 8443
    WS_PATH: str = "/ws"
    EXTERNAL_URL: str = ""

    # --- Database ---
    DATABASE_URL: str = (
        f"sqlite+aiosqlite:///{PROJECT_ROOT / 'server' / 'data' / 'framework.db'}"
    )

    # --- Security ---
    SECRET_KEY: str = _load_or_create_secret()
    AES_KEY_SIZE: int = 32  # 256-bit AES
    AES_NONCE_SIZE: int = 12  # 96-bit nonce for AES-GCM
    API_TOKEN: str = secrets.token_hex(32)

    REQUIRE_TLS: bool = False

    # --- CORS ---
    ALLOWED_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://localhost:8443",
    ]

    # --- Paths ---
    BASE_DIR: str = str(PROJECT_ROOT)
    MODULES_PATH: str = str(PROJECT_ROOT / "modules")
    LOOT_DIR: str = str(PROJECT_ROOT / "server" / "data" / "loot")

    # --- Session Management ---
    STALE_SESSION_TIMEOUT: int = 300  # seconds before a session is marked inactive
    CLEANUP_INTERVAL: int = 60  # seconds between cleanup sweeps

    model_config = {
        "env_prefix": "DOM_",
        "env_file": str(PROJECT_ROOT / ".env"),
        "env_file_encoding": "utf-8",
        "case_sensitive": True,
    }


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached singleton of the application settings."""
    return Settings()


def get_c2_url() -> str:
    """Return the externally reachable C2 URL (never 0.0.0.0)."""
    s = get_settings()
    if s.EXTERNAL_URL:
        return s.EXTERNAL_URL
    host = s.HOST
    if host in ("0.0.0.0", "::"):
        import socket
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            sock.connect(("8.8.8.8", 80))
            host = sock.getsockname()[0]
            sock.close()
        except Exception:
            host = "127.0.0.1"
    return f"http://{host}:{s.PORT}"
