"""
DOMinate Hooklet Engine - Encoding Chain

Payload encoding subsystem for bypassing WAF filters through
layered encoding chains. Each encoder transforms data in a
reversible way; chains compose multiple encoders in sequence.

Available encoders:
    - base64:          Standard base64 (RFC 4648)
    - hex:             Hex escapes (\\x41 or 0x41)
    - html_entities:   HTML hex entities (&#x41;)
    - unicode_escape:  JS Unicode escapes (\\u0041)
    - charcode:        String.fromCharCode() wrapping
    - url:             URL percent-encoding (%41), with double-encode support

Quick start:
    from hooklet_engine.encoders import encode_chain, decode_chain

    encoded = encode_chain("<script>alert(1)</script>", ["base64", "hex"])
    decoded = decode_chain(encoded, ["base64", "hex"])
    assert decoded == "<script>alert(1)</script>"
"""

from hooklet_engine.encoders.chain import (
    EncoderChain,
    decode_chain,
    encode_chain,
    get_all_encoders,
)

__all__ = [
    "EncoderChain",
    "encode_chain",
    "decode_chain",
    "get_all_encoders",
]
