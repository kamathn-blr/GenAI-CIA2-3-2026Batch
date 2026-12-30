"""FastAPI authentication, API-key verification, rate-limiting, and authorization dependencies."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional

import jwt
from fastapi import Depends, Header, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.rate_limit import rate_limiter
from app.core.security import decode_access_token, hash_api_key, verify_api_key_hash
from app.database import get_db
from app.models.entities import ApiKey, Group, GroupMember, User

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class AuthPrincipal:
    user: User
    auth_method: str  # "jwt" | "api_key"
    scopes: set[str]
    api_key: Optional[ApiKey] = None


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _authenticate_api_key(db: Session, raw_key: str) -> AuthPrincipal:
    settings = get_settings()
    if not raw_key.startswith("sl_live_") or len(raw_key) < 24:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid API key format.",
        )

    key_hash = hash_api_key(raw_key)
    api_key = db.query(ApiKey).filter(ApiKey.key_hash == key_hash).first()
    if not api_key or not verify_api_key_hash(raw_key, api_key.key_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid API key.",
        )
    if api_key.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="This API key has been revoked.",
        )
    now = datetime.now(timezone.utc)
    if api_key.expires_at is not None and _ensure_utc(api_key.expires_at) <= now:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="This API key has expired.",
        )

    allowed, _remaining, retry_after = rate_limiter.check(
        f"apikey:{api_key.id}", settings.api_key_rate_limit_per_minute
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="API key rate limit exceeded. Please retry later.",
            headers={"Retry-After": str(retry_after)},
        )

    user = db.query(User).filter(User.id == api_key.user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="API key owner account is inactive or missing.",
        )

    api_key.usage_count = (api_key.usage_count or 0) + 1
    api_key.last_used_at = now
    db.commit()

    scopes = {s.strip().lower() for s in api_key.scopes.split(",") if s.strip()}
    return AuthPrincipal(user=user, auth_method="api_key", scopes=scopes, api_key=api_key)


def _authenticate_jwt(db: Session, token: str) -> AuthPrincipal:
    try:
        payload = decode_access_token(token)
        user_id = int(payload["sub"])
        token_ver = int(payload["ver"])
    except (jwt.ExpiredSignatureError,):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if not user or user.token_version != token_ver:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session is no longer valid. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return AuthPrincipal(user=user, auth_method="jwt", scopes={"read", "write", "ai", "admin"})


def get_auth_principal(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
    db: Session = Depends(get_db),
) -> AuthPrincipal:
    """Authenticate via either X-API-Key (external apps) or Bearer JWT (user session)."""
    if x_api_key:
        principal = _authenticate_api_key(db, x_api_key.strip())
    elif credentials and credentials.scheme.lower() == "bearer" and credentials.credentials:
        principal = _authenticate_jwt(db, credentials.credentials.strip())
    else:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Provide Bearer token or X-API-Key header.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    request.state.user_id = principal.user.id
    request.state.auth_method = principal.auth_method
    return principal


def get_current_user(principal: AuthPrincipal = Depends(get_auth_principal)) -> User:
    return principal.user


def require_jwt_user(principal: AuthPrincipal = Depends(get_auth_principal)) -> User:
    """Restrict sensitive account actions (password change, API key CRUD, logout) to JWT sessions."""
    if principal.auth_method != "jwt":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This action requires an authenticated user session (JWT), not an API key.",
        )
    return principal.user


def require_scope(scope: str):
    def _checker(principal: AuthPrincipal = Depends(get_auth_principal)) -> AuthPrincipal:
        if principal.auth_method == "api_key" and scope not in principal.scopes:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"API key lacks required scope '{scope}'.",
            )
        return principal

    return _checker


def get_group_or_404(db: Session, group_id: int) -> Group:
    group = db.query(Group).filter(Group.id == group_id).first()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found.")
    return group


def require_group_membership(db: Session, group_id: int, user_id: int) -> tuple[Group, GroupMember]:
    group = get_group_or_404(db, group_id)
    membership = (
        db.query(GroupMember)
        .filter(GroupMember.group_id == group_id, GroupMember.user_id == user_id)
        .first()
    )
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this group.",
        )
    return group, membership


def require_group_admin(db: Session, group_id: int, user_id: int) -> tuple[Group, GroupMember]:
    group, membership = require_group_membership(db, group_id, user_id)
    if membership.role not in ("owner", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only group owners or admins can perform this action.",
        )
    return group, membership


def require_group_owner(db: Session, group_id: int, user_id: int) -> tuple[Group, GroupMember]:
    group, membership = require_group_membership(db, group_id, user_id)
    if membership.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the group owner can perform this action.",
        )
    return group, membership
