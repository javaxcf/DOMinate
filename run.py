#!/usr/bin/env python3
"""DOMinate C2 — launcher script. Run from project root."""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from server.config import get_settings

settings = get_settings()

os.environ.setdefault("DOM_SECRET_KEY", settings.SECRET_KEY)

if __name__ == "__main__":
    import uvicorn

    print(f"\n  DOMinate C2 starting on {settings.HOST}:{settings.PORT}\n")
    uvicorn.run(
        "server.main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=True,
        log_level="info",
    )
