"""SLATE core security utilities: scrypt password hashing, JWT tokens, and API key hashing."""
from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt

from app.config import get_settings

SCRYPT_N = 16384
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_DKLEN = 64
API_KEY_PREFIX = "sl_live_"


def hash_password(password: str) -> str:
    """Hash a plaintext password using stdlib scrypt with a random 16-byte salt."""
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=SCRYPT_DKLEN,
    )
    salt_b64 = base64.b64encode(salt).decode("ascii")
    hash_b64 = base64.b64encode(derived).decode("ascii")
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt_b64}${hash_b64}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a password against a stored scrypt hash in constant time."""
    try:
        scheme, n_s, r_s, p_s, salt_b64, hash_b64 = stored_hash.split("$")
        if scheme != "scrypt":
            return False
        salt = base64.b64decode(salt_b64.encode("ascii"))
        expected = base64.b64decode(hash_b64.encode("ascii"))
        computed = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=int(n_s),
            r=int(r_s),
            p=int(p_s),
            dklen=len(expected),
        )
        return hmac.compare_digest(computed, expected)
    except Exception:
        return False


def create_access_token(user_id: int, token_version: int, expires_minutes: int | None = None) -> tuple[str, datetime]:
    """Create a signed HS256 JWT containing user subject and server-side token_version."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    ttl = expires_minutes if expires_minutes is not None else settings.jwt_expire_minutes
    expires_at = now + timedelta(minutes=ttl)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "ver": token_version,
        "type": "access",
        "jti": secrets.token_urlsafe(16),
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    token = jwt.encode(payload, settings.resolved_secret_key(), algorithm=settings.jwt_algorithm)
    return token, expires_at


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate an access JWT."""
    settings = get_settings()
    payload = jwt.decode(
        token,
        settings.resolved_secret_key(),
        algorithms=[settings.jwt_algorithm],
        options={"require": ["sub", "exp", "iat", "ver", "type"]},
    )
    if payload.get("type") != "access":
        raise jwt.InvalidTokenError("Invalid token type")
    return payload


def generate_api_key() -> tuple[str, str, str]:
    """Generate an external developer API key.

    Returns (plaintext_key, key_prefix, key_hash).
    Only key_prefix and key_hash are persisted in the database.
    """
    raw_secret = secrets.token_urlsafe(32)
    plaintext = f"{API_KEY_PREFIX}{raw_secret}"
    prefix = plaintext[:16]
    key_hash = hash_api_key(plaintext)
    return plaintext, prefix, key_hash


def hash_api_key(plaintext_key: str) -> str:
    """Compute keyed HMAC-SHA256 hash for an API key using the server secret."""
    settings = get_settings()
    pepper = settings.resolved_secret_key().encode("utf-8")
    return hmac.new(pepper, plaintext_key.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_api_key_hash(plaintext_key: str, stored_hash: str) -> bool:
    """Constant-time check of an API key against its stored hash."""
    computed = hash_api_key(plaintext_key)
    return hmac.compare_digest(computed, stored_hash)


def generate_invite_token() -> str:
    """Generate a cryptographically secure group invitation token."""
    return secrets.token_urlsafe(24)


def hash_invite_token(token: str) -> str:
    """Hash invitation token for safe database lookup."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
