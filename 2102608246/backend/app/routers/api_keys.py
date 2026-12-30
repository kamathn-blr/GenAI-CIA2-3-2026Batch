"""External developer API key management endpoints (JWT session only)."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.deps import require_jwt_user
from app.core.security import generate_api_key
from app.database import get_db
from app.models.entities import ApiKey, User
from app.schemas.api import ApiKeyCreateRequest

router = APIRouter(prefix="/api/api-keys", tags=["API Keys"])


def _serialize_key(k: ApiKey) -> dict:
    now = datetime.now(timezone.utc)
    expires_at = k.expires_at
    if expires_at is not None and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    is_expired = expires_at is not None and expires_at <= now
    return {
        "id": k.id,
        "name": k.name,
        "key_prefix": k.key_prefix,
        "scopes": [s.strip() for s in k.scopes.split(",") if s.strip()],
        "usage_count": k.usage_count,
        "last_used_at": k.last_used_at,
        "expires_at": k.expires_at,
        "revoked_at": k.revoked_at,
        "is_expired": is_expired,
        "is_active": k.revoked_at is None and not is_expired,
        "created_at": k.created_at,
    }


@router.get("")
def list_api_keys(user: User = Depends(require_jwt_user), db: Session = Depends(get_db)):
    """List the user's API keys (hashed keys and plaintext secrets are never exposed)."""
    keys = (
        db.query(ApiKey)
        .filter(ApiKey.user_id == user.id)
        .order_by(ApiKey.created_at.desc())
        .all()
    )
    return {"api_keys": [_serialize_key(k) for k in keys]}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_api_key(
    payload: ApiKeyCreateRequest,
    user: User = Depends(require_jwt_user),
    db: Session = Depends(get_db),
):
    """Generate a new external API key. The plaintext key is returned ONCE upon creation."""
    plaintext, prefix, key_hash = generate_api_key()
    expires_at = (
        datetime.now(timezone.utc) + timedelta(days=payload.expires_in_days)
        if payload.expires_in_days
        else None
    )
    scopes_str = ",".join(sorted(set(payload.scopes)))

    api_key = ApiKey(
        user_id=user.id,
        name=payload.name.strip(),
        key_prefix=prefix,
        key_hash=key_hash,
        scopes=scopes_str,
        expires_at=expires_at,
    )
    db.add(api_key)
    db.commit()
    db.refresh(api_key)

    result = _serialize_key(api_key)
    result["secret_key"] = plaintext
    result["notice"] = "Store this key securely now. For security, it will never be shown again."
    return result


@router.delete("/{key_id}")
def revoke_api_key(
    key_id: int,
    user: User = Depends(require_jwt_user),
    db: Session = Depends(get_db),
):
    """Revoke an existing API key immediately."""
    api_key = db.query(ApiKey).filter(ApiKey.id == key_id, ApiKey.user_id == user.id).first()
    if not api_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API key not found.")
    if api_key.revoked_at is not None:
        return {"message": "API key is already revoked.", "id": key_id}
    api_key.revoked_at = datetime.now(timezone.utc)
    db.commit()
    return {"message": f"API key '{api_key.name}' revoked.", "id": key_id}
