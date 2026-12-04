"""
Inject hook.js into HTML responses from the proxied target.
Inserts a <script> tag before </body> or </html>, falling back to append.
"""

from __future__ import annotations

import re
from html import escape as _html_escape

_BODY_CLOSE = re.compile(rb"(</body\s*>)", re.IGNORECASE)
_HTML_CLOSE = re.compile(rb"(</html\s*>)", re.IGNORECASE)


def build_script_tag(hook_url: str) -> bytes:
    """Build the <script> tag that loads the hook."""
    safe_url = _html_escape(hook_url, quote=True)
    return f'<script src="{safe_url}" defer></script>'.encode()


def inject_hook(body: bytes, hook_url: str) -> bytes:
    """Inject hook.js loader into an HTML response body."""
    tag = build_script_tag(hook_url)

    match = _BODY_CLOSE.search(body)
    if match:
        return body[:match.start()] + tag + body[match.start():]

    match = _HTML_CLOSE.search(body)
    if match:
        return body[:match.start()] + tag + body[match.start():]

    return body + tag


def is_html_response(content_type: str | None) -> bool:
    """Check if the response content type indicates HTML."""
    if not content_type:
        return False
    ct = content_type.lower()
    return "text/html" in ct or "application/xhtml" in ct
