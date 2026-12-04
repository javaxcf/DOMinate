"""
Strip security headers from proxied responses to allow hook injection.
Removes CSP, X-Frame-Options, HSTS, and other protective headers.
"""

from __future__ import annotations

STRIP_HEADERS = {
    "content-security-policy",
    "content-security-policy-report-only",
    "x-frame-options",
    "x-content-type-options",
    "strict-transport-security",
    "x-xss-protection",
    "cross-origin-opener-policy",
    "cross-origin-embedder-policy",
    "cross-origin-resource-policy",
    "permissions-policy",
    "feature-policy",
    "expect-ct",
}


def strip_security_headers(headers: dict[str, str]) -> dict[str, str]:
    """Remove security headers that would block hook injection or framing."""
    return {
        k: v for k, v in headers.items()
        if k.lower() not in STRIP_HEADERS
    }


def rewrite_set_cookie(value: str, proxy_domain: str) -> str:
    """Rewrite Set-Cookie domain and remove Secure/SameSite restrictions."""
    parts = []
    for part in value.split(";"):
        stripped = part.strip().lower()
        if stripped.startswith("domain="):
            parts.append(f" Domain={proxy_domain}")
        elif stripped in ("secure", "httponly"):
            continue
        elif stripped.startswith("samesite="):
            parts.append(" SameSite=None")
        else:
            parts.append(part)
    return ";".join(parts)
