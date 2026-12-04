"""Tests for server/core/crypto.py — AES-256-GCM encrypt/decrypt roundtrip."""

from __future__ import annotations

import base64

import pytest

from server.core.crypto import decrypt, encrypt, generate_session_key, derive_key


class TestAESGCM:
    """Verify AES-256-GCM encrypt/decrypt roundtrip."""

    def test_roundtrip_string(self):
        key = generate_session_key()
        plaintext = '{"type":"heartbeat","ts":1234567890}'
        ciphertext = encrypt(plaintext, key)
        result = decrypt(ciphertext, key)
        assert result == plaintext

    def test_roundtrip_bytes(self):
        key = generate_session_key()
        data = b"binary payload content"
        ciphertext = encrypt(data, key)
        result = decrypt(ciphertext, key)
        assert result == data.decode("utf-8")

    def test_ciphertext_is_base64(self):
        key = generate_session_key()
        ciphertext = encrypt("test", key)
        decoded = base64.b64decode(ciphertext)
        assert len(decoded) > 12  # nonce (12) + ciphertext + tag (16)

    def test_nonce_uniqueness(self):
        key = generate_session_key()
        c1 = encrypt("same data", key)
        c2 = encrypt("same data", key)
        assert c1 != c2  # different nonce each time

    def test_wrong_key_fails(self):
        key1 = generate_session_key()
        key2 = generate_session_key()
        ciphertext = encrypt("secret", key1)
        with pytest.raises(Exception):
            decrypt(ciphertext, key2)

    def test_tampered_ciphertext_fails(self):
        key = generate_session_key()
        ciphertext = encrypt("secret", key)
        raw = bytearray(base64.b64decode(ciphertext))
        raw[-1] ^= 0xFF  # flip last byte
        tampered = base64.b64encode(bytes(raw)).decode("ascii")
        with pytest.raises(Exception):
            decrypt(tampered, key)

    def test_key_length_is_32_bytes(self):
        key = generate_session_key()
        assert len(key) == 32

    def test_empty_string(self):
        key = generate_session_key()
        ciphertext = encrypt("", key)
        result = decrypt(ciphertext, key)
        assert result == ""

    def test_large_payload(self):
        key = generate_session_key()
        data = "A" * 100_000
        ciphertext = encrypt(data, key)
        result = decrypt(ciphertext, key)
        assert result == data

    def test_unicode_payload(self):
        key = generate_session_key()
        data = '{"user":"joao","msg":"ola mundo 🌍"}'
        ciphertext = encrypt(data, key)
        result = decrypt(ciphertext, key)
        assert result == data


class TestHKDF:
    """Verify HKDF key derivation."""

    def test_derive_key_returns_32_bytes(self):
        key, salt = derive_key("shared-secret")
        assert len(key) == 32
        assert len(salt) == 16

    def test_derive_key_with_explicit_salt(self):
        salt = b"fixed-salt-12345"
        key1, s1 = derive_key("secret", salt=salt)
        key2, s2 = derive_key("secret", salt=salt)
        assert key1 == key2
        assert s1 == s2 == salt

    def test_derive_key_different_secrets(self):
        salt = b"same-salt-123456"
        k1, _ = derive_key("secret-a", salt=salt)
        k2, _ = derive_key("secret-b", salt=salt)
        assert k1 != k2
