"""
Schema validation for hooklet YAML configurations.
"""

from __future__ import annotations

from typing import Any

REQUIRED_FIELDS = {"name", "type"}

VALID_TYPES = {"proxy", "xss_stored", "xss_reflected", "xss_dom", "phishing", "deserialization", "injection", "mitm"}

PROXY_REQUIRED = {"target", "proxy"}


class HookletValidationError(Exception):
    pass


def validate_hooklet(hooklet: dict[str, Any]) -> list[str]:
    """Validate a hooklet config and return a list of errors (empty = valid)."""
    errors = []

    for field in REQUIRED_FIELDS:
        if field not in hooklet:
            errors.append(f"Missing required field: {field}")

    hooklet_type = hooklet.get("type", "")
    if hooklet_type and hooklet_type not in VALID_TYPES:
        errors.append(f"Invalid type: {hooklet_type}. Valid: {', '.join(sorted(VALID_TYPES))}")

    if hooklet_type == "proxy":
        errors.extend(_validate_proxy(hooklet))

    if hooklet_type in ("xss_stored", "xss_reflected", "xss_dom"):
        errors.extend(_validate_xss(hooklet))

    hook = hooklet.get("hook", {})
    if hook:
        errors.extend(_validate_hook_section(hook))

    return errors


def _validate_proxy(hooklet: dict) -> list[str]:
    errors = []
    target = hooklet.get("target", {})
    if "domains" not in target:
        errors.append("Proxy hooklet requires target.domains (list of domains)")

    proxy = hooklet.get("proxy", {})
    if not proxy.get("phishing_domain"):
        errors.append("Proxy hooklet requires proxy.phishing_domain")

    return errors


def _validate_xss(hooklet: dict) -> list[str]:
    errors = []
    payload = hooklet.get("payload", {})
    if not payload.get("variants") and not payload.get("context_aware"):
        errors.append("XSS hooklet requires payload.variants or payload.context_aware")
    return errors


def _validate_hook_section(hook: dict) -> list[str]:
    errors = []
    for key in ("auto_modules", "delayed_modules", "conditional_modules"):
        val = hook.get(key)
        if val is not None and not isinstance(val, list):
            errors.append(f"hook.{key} must be a list")
    return errors


def validate_strict(hooklet: dict[str, Any]) -> None:
    """Validate and raise on first error."""
    errors = validate_hooklet(hooklet)
    if errors:
        raise HookletValidationError("; ".join(errors))
