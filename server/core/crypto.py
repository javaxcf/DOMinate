"""
DOMinate C2 Cryptographic Utilities

AES-256-GCM encryption/decryption and HKDF key derivation for
securing the C2 <-> hook communication channel.
"""

from __future__ import annotations

import base64
import hmac
import hashlib
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives import hashes

# Defaults
_KEY_SIZE = 32   # AES-256
_NONCE_SIZE = 12  # 96-bit nonce for GCM


def generate_session_key() -> bytes:
    """Return a cryptographically random AES-256 key (32 bytes)."""
    return AESGCM.generate_key(bit_length=_KEY_SIZE * 8)


def encrypt(data: str | bytes, key: bytes, seq: int | None = None) -> str:
    """AES-256-GCM encrypt *data* with *key*.

    When *seq* is provided, the 4-byte big-endian sequence number is prepended
    to the output and used as AAD (matching the client-side channel.js format).

    Returns a base64-encoded string of ``[seq(4)] || nonce(12) || ciphertext || tag``.
    """
    if isinstance(data, str):
        data = data.encode("utf-8")

    nonce = os.urandom(_NONCE_SIZE)
    aesgcm = AESGCM(key)

    if seq is not None:
        seq_bytes = seq.to_bytes(4, "big")
        ciphertext = aesgcm.encrypt(nonce, data, seq_bytes)
        return base64.b64encode(seq_bytes + nonce + ciphertext).decode("ascii")

    ciphertext = aesgcm.encrypt(nonce, data, None)
    return base64.b64encode(nonce + ciphertext).decode("ascii")


def decrypt(data: str | bytes, key: bytes, expected_seq: int | None = None) -> str:
    """Decrypt a base64-encoded AES-256-GCM payload.

    When *expected_seq* is provided, the first 4 bytes are treated as the
    sequence number (AAD).  A ``ValueError`` is raised if the embedded sequence
    is below *expected_seq* (replay detected).

    Returns the plaintext as a UTF-8 string.
    """
    if isinstance(data, str):
        raw = base64.b64decode(data)
    else:
        raw = data

    aesgcm = AESGCM(key)

    if expected_seq is not None:
        seq_bytes = raw[:4]
        seq = int.from_bytes(seq_bytes, "big")
        if seq < expected_seq:
            raise ValueError(f"Replay detected: seq {seq} < expected {expected_seq}")
        nonce = raw[4 : 4 + _NONCE_SIZE]
        ciphertext = raw[4 + _NONCE_SIZE :]
        plaintext = aesgcm.decrypt(nonce, ciphertext, seq_bytes)
        return plaintext.decode("utf-8")

    nonce = raw[:_NONCE_SIZE]
    ciphertext = raw[_NONCE_SIZE:]
    plaintext = aesgcm.decrypt(nonce, ciphertext, None)
    return plaintext.decode("utf-8")


def compute_resume_token(session_id: str, session_key: bytes) -> str:
    """Compute an HMAC-SHA256 resume token from session_id and session_key."""
    return hmac.new(session_key, session_id.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_resume_token(session_id: str, session_key: bytes, token: str) -> bool:
    """Verify a resume token using constant-time comparison."""
    expected = compute_resume_token(session_id, session_key)
    return hmac.compare_digest(expected, token)


def derive_key(
    shared_secret: str,
    salt: bytes | None = None,
    info: bytes = b"dominate-session-key",
) -> tuple[bytes, bytes]:
    """Derive an AES-256 key from *shared_secret* via HKDF-SHA256.

    Parameters
    ----------
    shared_secret:
        Arbitrary secret string (e.g. pre-shared between C2 and hook).
    salt:
        Optional salt bytes.  If ``None`` a random 16-byte salt is generated.
    info:
        Context/application info for HKDF.

    Returns
    -------
    (derived_key, salt) -- both as ``bytes``.  When a salt was supplied, it is
    returned unchanged so the caller can store or transmit it.
    """
    if salt is None:
        salt = os.urandom(16)

    hkdf = HKDF(
        algorithm=hashes.SHA256(),
        length=_KEY_SIZE,
        salt=salt,
        info=info,
    )
    derived = hkdf.derive(shared_secret.encode("utf-8"))
    return derived, salt
