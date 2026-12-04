"""
Extract session tokens from cookies and response headers.
Matches patterns defined in the hooklet YAML configuration.
"""

from __future__ import annotations

import fnmatch
import logging
from datetime import datetime, timezone
from http.cookies import SimpleCookie

logger = logging.getLogger("dominate.hooklet.token_extractor")


def extract_tokens(
    response_headers: dict[str, str],
    token_config: list[dict],
    url: str,
) -> list[dict]:
    """Extract session tokens from response cookies and headers.

    token_config items:
      - {"cookie": "ESTSAUTH*"}       — match cookie by name glob
      - {"header": "Authorization"}   — match response header
    """
    results = []

    cookies = _parse_cookies(response_headers.get("set-cookie", ""))

    for rule in token_config:
        if "cookie" in rule:
            pattern = rule["cookie"]
            for name, value in cookies.items():
                if fnmatch.fnmatch(name, pattern):
                    results.append({
                        "type": "token",
                        "source": "proxy_cookie",
                        "name": name,
                        "value": value,
                        "url": url,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    })

        if "header" in rule:
            header_name = rule["header"].lower()
            for k, v in response_headers.items():
                if k.lower() == header_name:
                    results.append({
                        "type": "token",
                        "source": "proxy_header",
                        "name": k,
                        "value": v,
                        "url": url,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    })

    return results


def _parse_cookies(set_cookie_header: str) -> dict[str, str]:
    """Parse Set-Cookie header(s) into name→value dict."""
    if not set_cookie_header:
        return {}
    result = {}
    for part in set_cookie_header.split("\n"):
        try:
            cookie = SimpleCookie(part.strip())
            for name, morsel in cookie.items():
                result[name] = morsel.value
        except Exception:
            continue
    return result
