r"""
Unicode escape encoder for XSS payload encoding.

Encodes characters as JavaScript Unicode escapes (\uNNNN style).
This is effective for bypassing WAFs that inspect literal strings
but don't interpret JS Unicode escapes. JavaScript engines decode
these at parse time.

Example:
    encode("alert")  ->  "alert"
"""

import re

ENCODER_NAME = "unicode_escape"
DESCRIPTION = r"JavaScript Unicode escape encoding (\uNNNN style)"

# Matches \uNNNN and \u{NNNN} (ES6 extended escapes)
_UESCAPE_RE = re.compile(r"\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})")


def encode(data: str) -> str:
    r"""Encode every character as a \uNNNN JavaScript Unicode escape.

    Characters in the BMP (U+0000..U+FFFF) use \uNNNN.
    Characters outside the BMP use a surrogate pair (\uHHHH\uLLLL).

    Args:
        data: The plaintext string to encode.

    Returns:
        Unicode-escape-encoded string.

    Raises:
        TypeError: If data is not a string.
    """
    if not isinstance(data, str):
        raise TypeError(f"Expected str, got {type(data).__name__}")

    parts = []
    for char in data:
        cp = ord(char)
        if cp <= 0xFFFF:
            parts.append(f"\\u{cp:04x}")
        else:
            # Surrogate pair for characters outside BMP
            cp -= 0x10000
            high = 0xD800 + (cp >> 10)
            low = 0xDC00 + (cp & 0x3FF)
            parts.append(f"\\u{high:04x}\\u{low:04x}")
    return "".join(parts)


def decode(data: str) -> str:
    r"""Decode JavaScript Unicode escapes back to plaintext.

    Handles both \uNNNN and \u{NNNNNN} (ES6) formats.
    Non-escape characters are passed through unchanged.

    Args:
        data: The Unicode-escape-encoded string.

    Returns:
        Decoded plaintext string.

    Raises:
        TypeError: If data is not a string.
        ValueError: If an escape references an invalid codepoint.
    """
    if not isinstance(data, str):
        raise TypeError(f"Expected str, got {type(data).__name__}")

    result = []
    i = 0
    length = len(data)

    while i < length:
        if data[i:i + 2] == "\\u":
            # Check for \u{NNNN} (ES6 style)
            if i + 2 < length and data[i + 2] == "{":
                close = data.find("}", i + 3)
                if close == -1:
                    raise ValueError(
                        f"Unterminated Unicode escape at position {i}"
                    )
                hex_str = data[i + 3:close]
                try:
                    cp = int(hex_str, 16)
                    result.append(chr(cp))
                except (ValueError, OverflowError) as e:
                    raise ValueError(
                        f"Invalid codepoint in \\u{{{hex_str}}}: {e}"
                    ) from e
                i = close + 1
            # Standard \uNNNN
            elif i + 5 < length:
                hex_str = data[i + 2:i + 6]
                try:
                    cp = int(hex_str, 16)
                except ValueError as e:
                    raise ValueError(
                        f"Invalid hex in Unicode escape at position {i}: {e}"
                    ) from e

                # Check for surrogate pair
                if 0xD800 <= cp <= 0xDBFF:
                    if (
                        i + 11 < length
                        and data[i + 6:i + 8] == "\\u"
                    ):
                        low_hex = data[i + 8:i + 12]
                        try:
                            low = int(low_hex, 16)
                        except ValueError as e:
                            raise ValueError(
                                f"Invalid low surrogate at position {i + 6}: {e}"
                            ) from e
                        if 0xDC00 <= low <= 0xDFFF:
                            combined = (
                                0x10000
                                + ((cp - 0xD800) << 10)
                                + (low - 0xDC00)
                            )
                            result.append(chr(combined))
                            i += 12
                            continue
                    raise ValueError(
                        f"Lone high surrogate \\u{hex_str} at position {i}"
                    )
                elif 0xDC00 <= cp <= 0xDFFF:
                    raise ValueError(
                        f"Lone low surrogate \\u{hex_str} at position {i}"
                    )

                result.append(chr(cp))
                i += 6
            else:
                raise ValueError(
                    f"Truncated Unicode escape at position {i}"
                )
        else:
            result.append(data[i])
            i += 1

    return "".join(result)
