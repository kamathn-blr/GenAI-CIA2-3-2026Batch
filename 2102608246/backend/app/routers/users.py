"""User profile, preferences, and avatar endpoints."""
from __future__ import annotations

import secrets
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.config import UPLOADS_DIR, get_settings
from app.core.deps import get_current_user, require_jwt_user, require_scope
from app.core.image_validation import detect_image_format
from app.database import get_db
from app.models.entities import (
    ApiKey,
    Expense,
    Group,
    GroupMember,
    Notification,
    Settlement,
    User,
    UserPreference,
)
from app.routers.auth import serialize_user
from app.schemas.api import UpdateProfileRequest, UserOut
from app.services.money import MoneyValidationError, from_minor_units, normalize_currency
from app.services.usernames import (
    UsernameValidationError,
    is_username_available,
    normalize_username,
)

router = APIRouter(prefix="/api/users", tags=["Users"])

ALLOWED_AVATAR_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}


@router.get("/username-available")
def check_username_available(
    username: str = Query(..., min_length=1, max_length=32),
    db: Session = Depends(get_db),
):
    """Check whether a requested @username is valid and available."""
    try:
        normalized = normalize_username(username)
    except UsernameValidationError as exc:
        return {"username": username.strip().lstrip("@").lower(), "available": False, "reason": str(exc)}
    available = is_username_available(db, normalized)
    return {
        "username": normalized,
        "available": available,
        "reason": None if available else f"@{normalized} is already taken.",
    }


@router.get("/me", response_model=UserOut, dependencies=[Depends(require_scope("read"))])
def get_me(user: User = Depends(get_current_user)):
    """Get the authenticated user's profile and preferences."""
    return serialize_user(user)


@router.put("/me", response_model=UserOut, dependencies=[Depends(require_scope("write"))])
def update_me(
    payload: UpdateProfileRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update profile details and international preferences."""
    if payload.full_name is not None:
        cleaned = payload.full_name.strip()
        if len(cleaned) < 2:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Full name must be at least 2 characters.",
            )
        user.full_name = cleaned

    if payload.username is not None and payload.username.strip():
        try:
            normalized_username = normalize_username(payload.username)
        except UsernameValidationError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
        if not is_username_available(db, normalized_username, exclude_user_id=user.id):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Username '@{normalized_username}' is already taken.",
            )
        user.username = normalized_username

    if payload.upi_id is not None:
        raw_upi = payload.upi_id.strip().lower()
        if not raw_upi:
            user.upi_id = None
        else:
            import re

            if not re.match(r"^[a-z0-9._-]{2,64}@[a-z0-9]{2,64}$", raw_upi):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid UPI ID format. Example: name@okaxis or 9876543210@ybl",
                )
            user.upi_id = raw_upi

    if payload.country is not None:
        user.country = payload.country.strip().upper()

    if payload.preferred_currency is not None:
        try:
            user.preferred_currency = normalize_currency(payload.preferred_currency)
        except MoneyValidationError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if payload.preferences is not None:
        prefs = user.preferences
        if not prefs:
            prefs = UserPreference(user_id=user.id)
            db.add(prefs)
            db.flush()
        for field in (
            "timezone",
            "language",
            "theme",
            "date_format",
            "notify_invitations",
            "notify_expenses",
            "notify_settlements",
        ):
            val = getattr(payload.preferences, field)
            if val is not None:
                setattr(prefs, field, val)
        if "monthly_budget_minor" in payload.preferences.model_fields_set:
            mb = payload.preferences.monthly_budget_minor
            prefs.monthly_budget_minor = mb if (mb is not None and mb > 0) else None

    db.commit()
    db.refresh(user)
    return serialize_user(user)


@router.post("/me/avatar", response_model=UserOut)
async def upload_avatar(
    file: UploadFile = File(...),
    user: User = Depends(require_jwt_user),
    db: Session = Depends(get_db),
):
    """Upload a profile picture (PNG, JPG, WebP, or GIF, max 2 MB)."""
    settings = get_settings()
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_AVATAR_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Please upload PNG, JPEG, WebP, or GIF.",
        )

    data = await file.read()
    if len(data) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(data) > settings.max_avatar_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Profile image exceeds maximum allowed size of 2 MB.",
        )

    detected = detect_image_format(data)
    if not detected or detected[0] not in ALLOWED_AVATAR_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File contents are not a valid PNG, JPEG, WebP, or GIF image.",
        )
    _detected_mime, safe_ext = detected

    # Delete previous uploaded avatar if local
    if user.avatar_url and user.avatar_url.startswith("/uploads/"):
        old_path = UPLOADS_DIR / Path(user.avatar_url).name
        if old_path.exists():
            old_path.unlink(missing_ok=True)

    filename = f"avatar_{user.id}_{secrets.token_hex(8)}{safe_ext}"
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    target = UPLOADS_DIR / filename
    target.write_bytes(data)

    user.avatar_url = f"/uploads/{filename}"
    db.commit()
    db.refresh(user)
    return serialize_user(user)


@router.delete("/me/avatar", response_model=UserOut)
def delete_avatar(user: User = Depends(require_jwt_user), db: Session = Depends(get_db)):
    """Remove the user's current profile picture."""
    if user.avatar_url and user.avatar_url.startswith("/uploads/"):
        old_path = UPLOADS_DIR / Path(user.avatar_url).name
        if old_path.exists():
            old_path.unlink(missing_ok=True)
    user.avatar_url = None
    db.commit()
    db.refresh(user)
    return serialize_user(user)


@router.get("/me/export", dependencies=[Depends(require_scope("read"))])
def export_my_data(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Export all categorized records owned by or shared with the authenticated user (no secrets)."""
    memberships = db.query(GroupMember).filter(GroupMember.user_id == user.id).all()
    group_ids = [m.group_id for m in memberships]
    role_map = {m.group_id: m.role for m in memberships}

    groups = db.query(Group).filter(Group.id.in_(group_ids)).order_by(Group.id).all() if group_ids else []
    expenses = (
        db.query(Expense)
        .filter(Expense.group_id.in_(group_ids))
        .order_by(Expense.expense_date.desc())
        .all()
        if group_ids
        else []
    )
    settlements = (
        db.query(Settlement)
        .filter(Settlement.group_id.in_(group_ids))
        .order_by(Settlement.created_at.desc())
        .all()
        if group_ids
        else []
    )
    notifications = (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .all()
    )
    api_keys = db.query(ApiKey).filter(ApiKey.user_id == user.id).order_by(ApiKey.created_at.desc()).all()

    return {
        "exported_at_utc": datetime.now(timezone.utc).isoformat(),
        "account": serialize_user(user).model_dump(mode="json"),
        "groups": [
            {
                "id": g.id,
                "name": g.name,
                "category": g.category,
                "default_currency": g.default_currency,
                "my_role": role_map.get(g.id, "member"),
                "is_archived": g.is_archived,
                "created_at": g.created_at.isoformat(),
            }
            for g in groups
        ],
        "expenses": [
            {
                "id": e.id,
                "group_id": e.group_id,
                "title": e.title,
                "category": e.category,
                "currency": e.currency,
                "amount": from_minor_units(e.amount_minor, e.currency),
                "amount_minor": e.amount_minor,
                "split_method": e.split_method,
                "paid_by_id": e.paid_by_id,
                "expense_date": e.expense_date.isoformat(),
                "allocations": [
                    {
                        "user_id": a.user_id,
                        "share": from_minor_units(a.share_minor, e.currency),
                        "share_minor": a.share_minor,
                        "input_value": a.input_value,
                        "label": a.label,
                    }
                    for a in e.allocations
                ],
            }
            for e in expenses
        ],
        "settlements": [
            {
                "id": s.id,
                "group_id": s.group_id,
                "from_user_id": s.from_user_id,
                "to_user_id": s.to_user_id,
                "currency": s.currency,
                "amount": from_minor_units(s.amount_minor, s.currency),
                "amount_minor": s.amount_minor,
                "status": s.status,
                "payment_method": s.payment_method,
                "reference_note": s.reference_note,
                "created_at": s.created_at.isoformat(),
                "completed_at": s.completed_at.isoformat() if s.completed_at else None,
            }
            for s in settlements
        ],
        "notifications_count": len(notifications),
        "api_keys": [
            {
                "id": k.id,
                "name": k.name,
                "key_prefix": k.key_prefix,
                "scopes": k.scopes,
                "usage_count": k.usage_count,
                "revoked": k.revoked_at is not None,
                "created_at": k.created_at.isoformat(),
            }
            for k in api_keys
        ],
    }
