"""SLATE AI assistant endpoints powered by Google Gemini API."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.deps import get_current_user, require_group_membership, require_scope
from app.core.image_validation import detect_image_format
from app.core.rate_limit import rate_limiter
from app.database import get_db
from app.models.entities import GroupMember, User
from app.schemas.api import AiAssistantRequest, ParseExpenseRequest, ParseSettlementRequest
from app.services.ai_service import (
    AiServiceError,
    ask_slate_ai,
    parse_expense_deterministic,
    parse_expense_text_with_ai,
    parse_settlement_deterministic,
    parse_settlement_text_with_ai,
    scan_receipt_with_ai,
)
from app.services.guests import is_guest_email

ALLOWED_RECEIPT_MIME_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
}
MAX_RECEIPT_BYTES = 6 * 1024 * 1024  # 6 MB

router = APIRouter(prefix="/api/ai", tags=["SLATE AI"])


@router.get("/status", dependencies=[Depends(require_scope("read"))])
def ai_status():
    """Report whether backend Gemini AI integration is configured (never exposes secrets)."""
    settings = get_settings()
    configured = bool(settings.resolved_gemini_api_key())
    return {
        "configured": configured,
        "provider": "Google Gemini API",
        "model": settings.gemini_model,
        "message": (
            "SLATE AI is configured and ready."
            if configured
            else "GEMINI_API_KEY is not yet configured in the backend environment."
        ),
    }


@router.post("/assistant", dependencies=[Depends(require_scope("ai"))])
def chat_assistant(
    payload: AiAssistantRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Answer user questions about their authorized groups and expenses using Gemini AI."""
    settings = get_settings()
    allowed, _remaining, retry_after = rate_limiter.check(
        f"ai:{user.id}", settings.ai_rate_limit_per_minute
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="SLATE AI rate limit exceeded. Please wait a minute before asking again.",
            headers={"Retry-After": str(retry_after)},
        )

    if payload.group_id is not None:
        require_group_membership(db, payload.group_id, user.id)

    try:
        result = ask_slate_ai(
            db,
            user,
            payload.question,
            group_id=payload.group_id,
            history=[{"role": h.role, "content": h.content} for h in payload.history],
        )
        return result
    except AiServiceError as exc:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "detail": str(exc),
                "verified_context_available": exc.context_summary is not None,
                "group_count": exc.context_summary.get("group_count", 0) if exc.context_summary else 0,
            },
        )


@router.post("/scan-receipt", dependencies=[Depends(require_scope("ai"))])
async def scan_receipt(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
):
    """Scan a receipt/bill image using Gemini Vision and return structured line items."""
    settings = get_settings()
    allowed, _remaining, retry_after = rate_limiter.check(
        f"ai:{user.id}", settings.ai_rate_limit_per_minute
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="SLATE AI rate limit exceeded. Please wait a minute before scanning again.",
            headers={"Retry-After": str(retry_after)},
        )

    mime = (file.content_type or "").lower().strip()
    if mime == "image/jpg":
        mime = "image/jpeg"
    if mime not in ALLOWED_RECEIPT_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload a JPEG, PNG, WebP, or HEIC receipt image.",
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded image is empty.")
    if len(image_bytes) > MAX_RECEIPT_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Receipt image is too large (max 6 MB).",
        )

    detected = detect_image_format(image_bytes)
    if not detected or detected[0] not in ALLOWED_RECEIPT_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File contents are not a valid JPEG, PNG, WebP, or HEIC receipt image.",
        )
    verified_mime = detected[0]

    try:
        return scan_receipt_with_ai(image_bytes, verified_mime)
    except AiServiceError as exc:
        return JSONResponse(status_code=exc.status_code, content={"detail": str(exc)})


@router.post("/parse-expense", dependencies=[Depends(require_scope("ai"))])
def parse_expense(
    payload: ParseExpenseRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Parse a one-line natural-language expense description into structured form fields."""
    settings = get_settings()
    allowed, _remaining, retry_after = rate_limiter.check(
        f"ai:{user.id}", settings.ai_rate_limit_per_minute
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="SLATE AI rate limit exceeded. Please wait a minute before trying again.",
            headers={"Retry-After": str(retry_after)},
        )

    group, _membership = require_group_membership(db, payload.group_id, user.id)
    member_ids = [
        r[0] for r in db.query(GroupMember.user_id).filter(GroupMember.group_id == group.id).all()
    ]
    users_rows = db.query(User).filter(User.id.in_(member_ids)).all() if member_ids else []
    members_ctx = [
        {
            "id": u.id,
            "full_name": u.full_name,
            "username": getattr(u, "username", None),
            "email": u.email if not is_guest_email(u.email) else None,
            "email_prefix": u.email.split("@", 1)[0] if not is_guest_email(u.email) else None,
            "is_unregistered": bool(getattr(u, "is_placeholder", False)),
        }
        for u in users_rows
    ]

    try:
        return parse_expense_text_with_ai(
            payload.text,
            current_user_id=user.id,
            default_currency=group.default_currency,
            members=members_ctx,
        )
    except AiServiceError as exc:
        # Gracefully fall back to the deterministic local parser when Gemini is unavailable/rate-limited/times out
        if exc.status_code in (429, 502, 503, 504):
            try:
                return parse_expense_deterministic(
                    payload.text,
                    current_user_id=user.id,
                    default_currency=group.default_currency,
                    members=members_ctx,
                )
            except AiServiceError:
                pass
        return JSONResponse(status_code=exc.status_code, content={"detail": str(exc)})


@router.post("/parse-settlement", dependencies=[Depends(require_scope("ai"))])
def parse_settlement(
    payload: ParseSettlementRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Parse a one-line natural-language settlement payment note into structured fields."""
    settings = get_settings()
    allowed, _remaining, retry_after = rate_limiter.check(
        f"ai:{user.id}", settings.ai_rate_limit_per_minute
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="SLATE AI rate limit exceeded. Please wait a minute before trying again.",
            headers={"Retry-After": str(retry_after)},
        )

    group, _membership = require_group_membership(db, payload.group_id, user.id)
    member_ids = [
        r[0] for r in db.query(GroupMember.user_id).filter(GroupMember.group_id == group.id).all()
    ]
    users_rows = db.query(User).filter(User.id.in_(member_ids)).all() if member_ids else []
    members_ctx = [
        {
            "id": u.id,
            "full_name": u.full_name,
            "username": getattr(u, "username", None),
            "email": u.email if not is_guest_email(u.email) else None,
            "email_prefix": u.email.split("@", 1)[0] if not is_guest_email(u.email) else None,
            "is_unregistered": bool(getattr(u, "is_placeholder", False)),
        }
        for u in users_rows
    ]

    try:
        return parse_settlement_text_with_ai(
            payload.text,
            current_user_id=user.id,
            default_currency=group.default_currency,
            members=members_ctx,
        )
    except AiServiceError as exc:
        if exc.status_code in (429, 502, 503, 504):
            try:
                return parse_settlement_deterministic(
                    payload.text,
                    current_user_id=user.id,
                    default_currency=group.default_currency,
                    members=members_ctx,
                )
            except AiServiceError:
                pass
        return JSONResponse(status_code=exc.status_code, content={"detail": str(exc)})
