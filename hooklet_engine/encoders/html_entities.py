"""
HTML entity encoder for XSS payload encoding.

Encodes every character as a hexadecimal HTML entity (&#xNN; style).
This bypasses filters that match literal characters but not their
entity-encoded equivalents. Browsers decode entities before rendering,
so the payload executes normally.

Example:
    encode("<script>")  ->  "&#x3c;&#x73;&#x63;&#x72;&#x69;&#x70;&#x74;&#x3e;"
"""

import re

ENCODER_NAME = "html_entities"
DESCRIPTION = "HTML entity encoding (&#xNN; style, hexadecimal)"

_ENTITY_RE = re.compile(r"&#x([0-9a-fA-F]+);")


def encode(data: str) -> str:
    """Encode every character as a hex HTML entity.

    Each character is encoded as &#xHH; where HH is the hex codepoint.
    Multi-byte Unicode characters use the full codepoint (e.g. &#x1f600;).

    Args:
        data: The plaintext string to encode.

    Returns:
        HTML-entity-encoded string.

    Raises:
        TypeError: If data is not a string.
    """
    if not isinstance(data, str):
        raise TypeError(f"Expected str, got {type(data).__name__}")
    return "".join(f"&#x{ord(c):x};" for c in data)


def decode(data: str) -> str:
    """Decode hex HTML entities back to plaintext.

    Handles &#xHH; entities. Characters not wrapped in entities are
    passed through unchanged (mixed content is supported).

    Args:
        data: The HTML-entity-encoded string.

    Returns:
        Decoded plaintext string.

    Raises:
        TypeError: If data is not a string.
        ValueError: If an entity references an invalid codepoint.
    """
    if not isinstance(data, str):
        raise TypeError(f"Expected str, got {type(data).__name__}")

    def _replace(match: re.Match) -> str:
        codepoint = int(match.group(1), 16)
        try:
            return chr(codepoint)
        except (ValueError, OverflowError) as e:
            raise ValueError(
                f"Invalid codepoint in entity &#x{match.group(1)};: {e}"
            ) from e

    return _ENTITY_RE.sub(_replace, data)
