"""
Deserialization exploitation subsystem.

Provides a gadget database, payload builder, and vulnerability detector
for identifying and exploiting insecure deserialization across multiple
frameworks and languages.
"""

from .detector import DeserFinding, analyze_response, scan_multiple, scan_url
from .gadget_db import (
    Gadget,
    get_all_gadgets,
    get_by_framework,
    get_by_language,
    get_by_name,
    get_by_tag,
    search,
)
from .payload_builder import (
    BuiltPayload,
    build_all_encodings,
    build_payload,
    build_with_http_request,
)

__all__ = [
    "Gadget",
    "get_all_gadgets",
    "get_by_framework",
    "get_by_language",
    "get_by_name",
    "get_by_tag",
    "search",
    "BuiltPayload",
    "build_payload",
    "build_with_http_request",
    "build_all_encodings",
    "DeserFinding",
    "analyze_response",
    "scan_url",
    "scan_multiple",
]
