import logging
from typing import Annotated

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings
from app.core.errors import AppError

logger = logging.getLogger(__name__)
bearer = HTTPBearer(auto_error=False)

def get_current_user(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]):
    settings = get_settings()
    if not credentials:
        if not settings.auth_required:
            return {"id": "local-development-user", "email": "local@example.com"}
        raise AppError(401, "AUTH_REQUIRED", "A Supabase access token is required.")
    if not settings.supabase_jwt_secret:
        raise AppError(503, "AUTH_NOT_CONFIGURED", "SUPABASE_JWT_SECRET is not configured.")
    try:
        payload = jwt.decode(credentials.credentials, settings.supabase_jwt_secret, algorithms=["HS256"], audience="authenticated")
    except jwt.PyJWTError as exc:
        logger.info("Rejected access token: %s", exc.__class__.__name__)
        raise AppError(401, "INVALID_TOKEN", "The access token is invalid or expired.") from exc
    user_id = payload.get("sub")
    if not user_id:
        raise AppError(401, "INVALID_TOKEN", "The access token has no user identifier.")
    return {"id": user_id, "email": payload.get("email")}
