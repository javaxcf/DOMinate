"""Module catalogue API routes.

Scans the on-disk modules/ directory for JavaScript implant modules and
exposes them via REST so operators can browse, inspect, create, and delete
available payloads.
"""

from __future__ import annotations

import logging
import re
from pathlib import Path
from typing import Optional

import aiofiles
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from server.config import get_settings

logger = logging.getLogger(__name__)

router = APIRouter(tags=["modules"])

MODULES_DIR = Path(get_settings().MODULES_PATH)


class ModuleInfo(BaseModel):
    name: str
    category: str
    description: str | None = None
    path: str


class ModuleListResponse(BaseModel):
    modules: list[ModuleInfo]
    total: int


async def _read_description(filepath: Path) -> str | None:
    """Return the description extracted from the first-line ``// ...`` comment."""
    try:
        async with aiofiles.open(filepath, mode="r", encoding="utf-8") as fh:
            first_line = await fh.readline()
        first_line = first_line.strip()
        if first_line.startswith("//"):
            return first_line.lstrip("/").strip()
    except Exception:
        logger.debug("Could not read description from %s", filepath)
    return None


def _validate_path_component(value: str) -> bool:
    """Guard against path-traversal attempts."""
    return ".." not in value and "/" not in value and "\\" not in value


@router.get("/modules", response_model=ModuleListResponse)
async def list_modules(
    category: Optional[str] = None,
) -> ModuleListResponse:
    """List all available JS modules, optionally filtered by category."""
    if not MODULES_DIR.is_dir():
        raise HTTPException(status_code=500, detail="Modules directory not found")

    modules: list[ModuleInfo] = []

    for category_dir in sorted(MODULES_DIR.iterdir()):
        if not category_dir.is_dir():
            continue
        cat_name = category_dir.name
        if category and cat_name != category:
            continue

        for js_file in sorted(category_dir.glob("*.js")):
            description = await _read_description(js_file)
            modules.append(
                ModuleInfo(
                    name=js_file.stem,
                    category=cat_name,
                    description=description,
                    path=str(js_file.relative_to(MODULES_DIR)),
                )
            )

    return ModuleListResponse(modules=modules, total=len(modules))


@router.get("/modules/{category}/{name}")
async def get_module(category: str, name: str) -> dict:
    """Return the JS source code of a specific module."""
    if not _validate_path_component(category) or not _validate_path_component(name):
        raise HTTPException(status_code=400, detail="Invalid category or module name")

    filepath = MODULES_DIR / category / f"{name}.js"

    if not filepath.is_file():
        raise HTTPException(
            status_code=404,
            detail=f"Module '{category}/{name}' not found",
        )

    try:
        filepath.resolve().relative_to(MODULES_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=403, detail="Access denied")

    try:
        async with aiofiles.open(filepath, mode="r", encoding="utf-8") as fh:
            code = await fh.read()
    except Exception:
        logger.exception("Failed to read module %s/%s", category, name)
        raise HTTPException(status_code=500, detail="Failed to read module")

    return {"name": name, "category": category, "code": code}


class ModuleCreate(BaseModel):
    category: str
    name: str
    code: str
    description: str = ""


_VALID_NAME = re.compile(r"^[a-zA-Z0-9_-]+$")


@router.post("/modules", status_code=201)
async def create_module(body: ModuleCreate) -> dict:
    """Create or overwrite a custom module."""
    if not _VALID_NAME.match(body.category) or not _VALID_NAME.match(body.name):
        raise HTTPException(status_code=400, detail="Invalid category or module name (alphanumeric, _, - only)")

    cat_dir = MODULES_DIR / body.category
    cat_dir.mkdir(parents=True, exist_ok=True)
    filepath = cat_dir / f"{body.name}.js"

    code = body.code
    if body.description and not code.lstrip().startswith("//"):
        code = f"// {body.description}\n{code}"

    async with aiofiles.open(filepath, mode="w", encoding="utf-8") as fh:
        await fh.write(code)

    logger.info("Custom module saved: %s/%s (%d bytes)", body.category, body.name, len(code))
    return {"name": body.name, "category": body.category, "path": f"{body.category}/{body.name}", "size": len(code)}


@router.delete("/modules/{category}/{name}")
async def delete_module(category: str, name: str) -> dict:
    """Delete a custom module."""
    if not _validate_path_component(category) or not _validate_path_component(name):
        raise HTTPException(status_code=400, detail="Invalid category or module name")

    filepath = MODULES_DIR / category / f"{name}.js"

    if not filepath.is_file():
        raise HTTPException(status_code=404, detail=f"Module '{category}/{name}' not found")

    try:
        filepath.resolve().relative_to(MODULES_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=403, detail="Access denied")

    filepath.unlink()
    logger.info("Module deleted: %s/%s", category, name)
    return {"detail": f"Module '{category}/{name}' deleted"}
