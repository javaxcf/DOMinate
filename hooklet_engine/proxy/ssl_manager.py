"""
SSL certificate management for hooklet proxy domains.
Supports self-signed certs for dev and Let's Encrypt for production.
"""

from __future__ import annotations

import logging
import re
import subprocess
from pathlib import Path

logger = logging.getLogger("dominate.hooklet.ssl")

DEFAULT_CERT_DIR = Path(__file__).resolve().parent.parent.parent / "certs"

_DOMAIN_RE = re.compile(r"^[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$")


def _validate_domain(domain: str) -> str:
    if not _DOMAIN_RE.match(domain) or ".." in domain or "/" in domain:
        raise ValueError(f"Invalid domain name: {domain!r}")
    return domain


def ensure_cert_dir(cert_dir: Path | None = None) -> Path:
    d = cert_dir or DEFAULT_CERT_DIR
    d.mkdir(parents=True, exist_ok=True)
    return d


def generate_self_signed(domain: str, cert_dir: Path | None = None) -> tuple[Path, Path]:
    """Generate a self-signed certificate for development use."""
    domain = _validate_domain(domain)
    d = ensure_cert_dir(cert_dir)
    cert_path = (d / f"{domain}.crt").resolve()
    key_path = (d / f"{domain}.key").resolve()
    if not cert_path.is_relative_to(d.resolve()) or not key_path.is_relative_to(d.resolve()):
        raise ValueError(f"Domain produces path outside cert directory: {domain!r}")

    if cert_path.exists() and key_path.exists():
        logger.info("Using existing self-signed cert for %s", domain)
        return cert_path, key_path

    subprocess.run([
        "openssl", "req", "-x509", "-newkey", "rsa:2048",
        "-keyout", str(key_path),
        "-out", str(cert_path),
        "-days", "365",
        "-nodes",
        "-subj", f"/CN={domain.replace('/', '')}",
    ], check=True, capture_output=True)

    logger.info("Generated self-signed cert for %s", domain)
    return cert_path, key_path


def request_letsencrypt(domain: str, email: str, cert_dir: Path | None = None) -> tuple[Path, Path]:
    """Request a Let's Encrypt certificate via certbot standalone."""
    domain = _validate_domain(domain)
    d = ensure_cert_dir(cert_dir)

    subprocess.run([
        "certbot", "certonly", "--standalone",
        "-d", domain,
        "--email", email,
        "--agree-tos", "--non-interactive",
        "--cert-path", str(d / f"{domain}.crt"),
        "--key-path", str(d / f"{domain}.key"),
    ], check=True, capture_output=True)

    cert_path = d / f"{domain}.crt"
    key_path = d / f"{domain}.key"

    le_live = Path(f"/etc/letsencrypt/live/{domain}")
    if le_live.exists():
        cert_path = le_live / "fullchain.pem"
        key_path = le_live / "privkey.pem"

    logger.info("Obtained Let's Encrypt cert for %s", domain)
    return cert_path, key_path


def get_ssl_context(domain: str, use_letsencrypt: bool = False, email: str = "") -> tuple[Path, Path] | None:
    """Get or create SSL cert/key pair for a domain."""
    try:
        if use_letsencrypt and email:
            return request_letsencrypt(domain, email)
        return generate_self_signed(domain)
    except Exception:
        logger.exception("Failed to obtain SSL certificate for %s", domain)
        return None
