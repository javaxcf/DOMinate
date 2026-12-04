r"""
Hex encoder for XSS payload encoding.

Encodes each byte as a hex escape. Supports two output formats:
  - backslash-x:  \x41\x42\x43  (default, JavaScript string literal style)
  - 0x prefix:    0x41 0x42 0x43  (space-separated, useful for some contexts)

Decoding accepts either format (and mixed).
"""

import re

ENCODER_NAME = "hex"
DESCRIPTION = r"Hex encoding (\x41 or 0x41 style)"

# Patterns for decoding
_BACKSLASH_X_RE = re.compile(r"\\x([0-9a-fA-F]{2})")
_ZERO_X_RE = re.compile(r"0x([0-9a-fA-F]{2})")


def encode(data: str, style: str = "backslash") -> str:
    r"""Encode a string to hex escape sequences.

    Args:
        data: The plaintext string to encode.
        style: "backslash" for \x41 (default) or "0x" for 0x41.

    Returns:
        Hex-encoded string.

    Raises:
        TypeError: If data is not a string.
        ValueError: If style is not recognized.
    """
    if not isinstance(data, str):
        raise TypeError(f"Expected str, got {type(data).__name__}")
    if style not in ("backslash", "0x"):
        raise ValueError(f"Unknown hex style: {style!r}. Use 'backslash' or '0x'.")

    raw = data.encode("utf-8")
    if style == "0x":
        return " ".join(f"0x{b:02x}" for b in raw)
    return "".join(f"\\x{b:02x}" for b in raw)


def decode(data: str) -> str:
    r"""Decode hex escape sequences back to plaintext.

    Accepts both \x41 and 0x41 formats (and mixed).

    Args:
        data: The hex-encoded string.

    Returns:
        Decoded plaintext string.

    Raises:
        TypeError: If data is not a string.
        ValueError: If decoding fails.
    """
    if not isinstance(data, str):
        raise TypeError(f"Expected str, got {type(data).__name__}")

    # Normalize: replace 0xNN with \xNN, strip spaces
    normalized = _ZERO_X_RE.sub(r"\\x\1", data)
    normalized = normalized.replace(" ", "")

    # Extract all hex pairs
    hex_pairs = _BACKSLASH_X_RE.findall(normalized)
    if not hex_pairs:
        raise ValueError("No valid hex escape sequences found in input")

    # Verify the entire string is consumed by hex escapes
    reconstructed = "".join(f"\\x{h}" for h in hex_pairs)
    if reconstructed != normalized:
        raise ValueError(
            "Input contains non-hex-escape characters mixed with hex sequences"
        )

    try:
        raw = bytes(int(h, 16) for h in hex_pairs)
        return raw.decode("utf-8")
    except Exception as e:
        raise ValueError(f"Failed to decode hex data: {e}") from e
