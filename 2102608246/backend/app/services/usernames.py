"""Username normalization, validation, and unique handle generation."""
from __future__ import annotations

import re

from sqlalchemy.orm import Session

from app.models.entities import User

USERNAME_RE = re.compile(r"^[a-z0-9][a-z0-9._]{2,29}$")
RESERVED_USERNAMES = {
    "admin",
    "administrator",
    "support",
    "help",
    "slate",
    "slateai",
    "system",
    "root",
    "api",
    "docs",
    "login",
    "register",
    "settings",
    "privacy",
    "null",
    "undefined",
}


class UsernameValidationError(ValueError):
    """Raised when a requested username violates format or reserved-name rules."""


def normalize_username(raw: str) -> str:
    cleaned = (raw or "").strip().lstrip("@").lower()
    if not cleaned:
        raise UsernameValidationError("Username cannot be empty.")
    if len(cleaned) < 3 or len(cleaned) > 30:
        raise UsernameValidationError("Username must be between 3 and 30 characters.")
    if not USERNAME_RE.match(cleaned):
        raise UsernameValidationError(
            "Username must start with a letter or number and contain only lowercase letters, numbers, '.' or '_'."
        )
    if ".." in cleaned or "__" in cleaned:
        raise UsernameValidationError("Username cannot contain consecutive dots or underscores.")
    if cleaned in RESERVED_USERNAMES:
        raise UsernameValidationError(f"Username '@{cleaned}' is reserved. Please pick another.")
    return cleaned


def is_username_available(db: Session, username: str, *, exclude_user_id: int | None = None) -> bool:
    query = db.query(User.id).filter(User.username == username)
    if exclude_user_id is not None:
        query = query.filter(User.id != exclude_user_id)
    return query.first() is None


def generate_unique_username(db: Session, seed: str) -> str:
    """Derive a clean unique username from an email prefix or full name."""
    raw = (seed or "user").split("@")[0].lower()
    base = re.sub(r"[^a-z0-9._]+", "_", raw).strip("._")
    base = re.sub(r"[._]{2,}", "_", base)
    if not base or not base[0].isalnum():
        base = f"user_{base}".strip("_")
    base = base[:24]
    if len(base) < 3:
        base = f"{base}user"[:24]
    if base in RESERVED_USERNAMES:
        base = f"{base}_app"

    candidate = base
    suffix = 2
    while not is_username_available(db, candidate):
        tail = f"_{suffix}"
        candidate = f"{base[: 30 - len(tail)]}{tail}"
        suffix += 1
    return candidate
