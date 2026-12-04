"""
Hooklet YAML loader — reads and parses hooklet configuration files.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

import yaml

logger = logging.getLogger("dominate.hooklet.loader")


def load_hooklet(path: Path) -> dict[str, Any]:
    """Load a single hooklet YAML file and return its config."""
    with open(path, "r") as f:
        data = yaml.safe_load(f)

    if not isinstance(data, dict):
        raise ValueError(f"Invalid hooklet format in {path}: expected mapping")

    data["_source_path"] = str(path)
    return data


def load_hooklets_from_dir(directory: Path) -> list[dict[str, Any]]:
    """Load all hooklet YAML files from a directory (recursive)."""
    hooklets = []
    if not directory.is_dir():
        logger.warning("Hooklet directory does not exist: %s", directory)
        return hooklets

    for path in sorted(directory.rglob("*.yaml")):
        try:
            hooklet = load_hooklet(path)
            hooklets.append(hooklet)
            logger.debug("Loaded hooklet: %s from %s", hooklet.get("name", "unknown"), path)
        except Exception:
            logger.exception("Failed to load hooklet from %s", path)

    logger.info("Loaded %d hooklets from %s", len(hooklets), directory)
    return hooklets


def load_hooklet_by_name(directory: Path, name: str) -> dict[str, Any] | None:
    """Find and load a hooklet by its 'name' field."""
    for path in directory.rglob("*.yaml"):
        try:
            hooklet = load_hooklet(path)
            if hooklet.get("name") == name:
                return hooklet
        except Exception:
            continue
    return None
