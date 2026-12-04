"""
URL encoder for XSS payload encoding.

Encodes every byte as a percent-encoded sequence (%NN style).
Unlike urllib's quote(), this encodes ALL characters (not just
special ones), making it effective against WAFs that decode one
layer of URL encoding before inspection.

Supports double-encoding (%2541 = %41 decoded once = 'A' decoded twice),
which is useful when the server URL-decodes before the WAF inspects.

Example:
    encode("<script>")  ->  "%3c%73%63%72%69%70%74%3e"
    encode("<script>", double=True)  ->  "%253c%2573%2563%2572%2569%2570%2574%253e"
"""

import re

ENCODER_NAME = "url"
DESCRIPTION = "URL percent-encoding (%NN style), supports double-encoding"

_PERCENT_RE = re.compile(r"%([0-9a-fA-F]{2})")


def encode(data: str, double: bool = False) -> str:
    """Encode every byte as a percent-encoded sequence.

    Args:
        data: The plaintext string to encode.
        double: If True, apply encoding twice (double URL encoding).

    Returns:
        URL-encoded string.

    Raises:
        TypeError: If data is not a string.
    """
    if not isinstance(data, str):
        raise TypeError(f"Expected str, got {type(data).__name__}")

    raw = data.encode("utf-8")
    encoded = "".join(f"%{b:02x}" for b in raw)

    if double:
        # Encode the percent signs: % -> %25
        raw2 = encoded.encode("utf-8")
        encoded = "".join(f"%{b:02x}" for b in raw2)

    return encoded


def decode(data: str, double: bool = False) -> str:
    """Decode a URL percent-encoded string back to plaintext.

    Args:
        data: The URL-encoded string.
        double: If True, decode twice (for double URL encoding).

    Returns:
        Decoded plaintext string.

    Raises:
        TypeError: If data is not a string.
        ValueError: If decoding fails.
    """
    if not isinstance(data, str):
        raise TypeError(f"Expected str, got {type(data).__name__}")

    try:
        result = _decode_single(data)
        if double:
            result = _decode_single(result)
        return result
    except Exception as e:
        raise ValueError(f"Failed to URL-decode: {e}") from e


def _decode_single(data: str) -> str:
    """Perform a single pass of URL percent-decoding.

    Args:
        data: Percent-encoded string.

    Returns:
        Decoded string (one layer removed).
    """
    parts = []
    byte_buffer = bytearray()
    i = 0
    length = len(data)

    while i < length:
        if data[i] == "%" and i + 2 < length:
            hex_str = data[i + 1:i + 3]
            try:
                byte_buffer.append(int(hex_str, 16))
                i += 3
                continue
            except ValueError:
                pass

        # Flush any buffered bytes before appending a literal char
        if byte_buffer:
            parts.append(byte_buffer.decode("utf-8", errors="replace"))
            byte_buffer = bytearray()

        parts.append(data[i])
        i += 1

    # Flush remaining bytes
    if byte_buffer:
        parts.append(byte_buffer.decode("utf-8", errors="replace"))

    return "".join(parts)
