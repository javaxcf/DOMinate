"""
Base64 encoder for XSS payload encoding.

Encodes/decodes data using standard base64 (RFC 4648).
Useful for bypassing filters that block plaintext payloads,
especially with atob()/btoa() in JavaScript contexts.
"""

import base64


ENCODER_NAME = "base64"
DESCRIPTION = "Standard base64 encoding (RFC 4648)"


def encode(data: str) -> str:
    """Encode a string to base64.

    Args:
        data: The plaintext string to encode.

    Returns:
        Base64-encoded string.

    Raises:
        TypeError: If data is not a string.
    """
    if not isinstance(data, str):
        raise TypeError(f"Expected str, got {type(data).__name__}")
    return base64.b64encode(data.encode("utf-8")).decode("ascii")


def decode(data: str) -> str:
    """Decode a base64 string back to plaintext.

    Args:
        data: The base64-encoded string.

    Returns:
        Decoded plaintext string.

    Raises:
        TypeError: If data is not a string.
        ValueError: If data is not valid base64.
    """
    if not isinstance(data, str):
        raise TypeError(f"Expected str, got {type(data).__name__}")
    try:
        return base64.b64decode(data.encode("ascii")).decode("utf-8")
    except Exception as e:
        raise ValueError(f"Invalid base64 data: {e}") from e
