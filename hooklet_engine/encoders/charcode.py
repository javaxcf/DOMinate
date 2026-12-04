"""
String.fromCharCode() encoder for XSS payload encoding.

Wraps the payload in a String.fromCharCode() call, encoding each
character as its decimal codepoint. This is one of the most common
XSS encoding techniques for bypassing WAFs.

Example:
    encode("alert(1)")
    -> "String.fromCharCode(97,108,101,114,116,40,49,41)"
"""

import re

ENCODER_NAME = "charcode"
DESCRIPTION = "String.fromCharCode() encoding for JavaScript payloads"

_CHARCODE_RE = re.compile(
    r"String\.fromCharCode\(([0-9,\s]+)\)", re.IGNORECASE
)


def encode(data: str) -> str:
    """Encode a string as a String.fromCharCode() expression.

    Each character is converted to its decimal Unicode codepoint.
    The output is a valid JavaScript expression that evaluates to the
    original string.

    Args:
        data: The plaintext string to encode.

    Returns:
        A String.fromCharCode(...) expression.

    Raises:
        TypeError: If data is not a string.
    """
    if not isinstance(data, str):
        raise TypeError(f"Expected str, got {type(data).__name__}")
    if not data:
        return "String.fromCharCode()"
    codes = ",".join(str(ord(c)) for c in data)
    return f"String.fromCharCode({codes})"


def decode(data: str) -> str:
    """Decode a String.fromCharCode() expression back to plaintext.

    Extracts the numeric codepoints from the expression and converts
    them back to characters.

    Args:
        data: A String.fromCharCode(...) expression.

    Returns:
        Decoded plaintext string.

    Raises:
        TypeError: If data is not a string.
        ValueError: If the input is not a valid String.fromCharCode() expression.
    """
    if not isinstance(data, str):
        raise TypeError(f"Expected str, got {type(data).__name__}")

    match = _CHARCODE_RE.search(data)
    if not match:
        raise ValueError(
            "Input is not a valid String.fromCharCode() expression"
        )

    codes_str = match.group(1).strip()
    if not codes_str:
        return ""

    try:
        codes = [int(c.strip()) for c in codes_str.split(",") if c.strip()]
    except ValueError as e:
        raise ValueError(f"Invalid character code in expression: {e}") from e

    try:
        return "".join(chr(c) for c in codes)
    except (ValueError, OverflowError) as e:
        raise ValueError(f"Invalid codepoint value: {e}") from e
