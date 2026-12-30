"""Helpers for unregistered (email-invited) and guest (name-only) placeholder group members."""
from __future__ import annotations

import re
import secrets

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.entities import User

GUEST_EMAIL_DOMAIN = "@guest.slate.local"
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def is_guest_email(email: str | None) -> bool:
    return bool(email and email.strip().lower().endswith(GUEST_EMAIL_DOMAIN))


def looks_like_email(raw: str | None) -> bool:
    return bool(raw and EMAIL_RE.match(raw.strip()))


def derive_display_name_from_email(email: str) -> str:
    """Turn e.g. 'shaurya.jha07@gmail.com' into 'Shaurya Jha07'."""
    local = (email or "guest").split("@", 1)[0].split("+", 1)[0]
    cleaned = re.sub(r"[._\-]+", " ", local)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if len(cleaned) < 2:
        return "Guest"
    return cleaned.title()[:120]


def make_guest_email(full_name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "", (full_name or "guest").lower())[:20] or "guest"
    return f"guest.{slug}.{secrets.token_hex(4)}{GUEST_EMAIL_DOMAIN}"


def create_placeholder_user(
    db: Session,
    *,
    email: str | None = None,
    full_name: str | None = None,
    country: str = "IN",
    preferred_currency: str = "INR",
) -> User:
    """Create an inactive placeholder User row so unregistered people can split bills immediately.

    When that person later registers or signs in with Google using the matching email,
    their placeholder record is upgraded in-place, preserving every group, expense, and balance.
    """
    norm_email = email.strip().lower() if email and email.strip() else None
    if norm_email:
        display_name = (full_name or "").strip()[:120] or derive_display_name_from_email(norm_email)
        final_email = norm_email
    else:
        display_name = (full_name or "").strip()[:120] or "Guest"
        final_email = make_guest_email(display_name)

    user = User(
        full_name=display_name,
        username=None,
        email=final_email,
        password_hash=hash_password(secrets.token_urlsafe(48)),
        country=(country or "IN").upper()[:2],
        preferred_currency=(preferred_currency or "INR").upper()[:3],
        auth_provider="placeholder",
        email_verified=False,
        is_placeholder=True,
        is_active=False,
        token_version=1,
    )
    db.add(user)
    db.flush()
    return user
