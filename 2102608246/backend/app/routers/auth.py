"""Authentication endpoints: register, login, logout, password change."""
from __future__ import annotations

from datetime import datetime, timezone
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.deps import require_jwt_user
from app.core.security import create_access_token, hash_password, verify_password
from app.database import get_db
from app.models.entities import Group, GroupMember, Invitation, Notification, User, UserPreference
from app.schemas.api import (
    AuthResponse,
    ChangePasswordRequest,
    GoogleAuthRequest,
    LoginRequest,
    RegisterRequest,
    UserOut,
    UserPreferencesOut,
)
from app.services.money import MoneyValidationError, normalize_currency
from app.services.usernames import (
    UsernameValidationError,
    generate_unique_username,
    is_username_available,
    normalize_username,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

GOOGLE_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}


def serialize_user(user: User) -> UserOut:
    prefs = user.preferences
    prefs_out = UserPreferencesOut(
        timezone=prefs.timezone if prefs else "UTC",
        language=prefs.language if prefs else "en",
        theme=prefs.theme if prefs else "system",
        date_format=prefs.date_format if prefs else "medium",
        notify_invitations=prefs.notify_invitations if prefs else True,
        notify_expenses=prefs.notify_expenses if prefs else True,
        notify_settlements=prefs.notify_settlements if prefs else True,
        monthly_budget_minor=getattr(prefs, "monthly_budget_minor", None) if prefs else None,
    )
    return UserOut(
        id=user.id,
        full_name=user.full_name,
        username=getattr(user, "username", None),
        email=user.email,
        country=user.country,
        preferred_currency=user.preferred_currency,
        avatar_url=user.avatar_url,
        upi_id=getattr(user, "upi_id", None),
        auth_provider=getattr(user, "auth_provider", "email") or "email",
        email_verified=bool(getattr(user, "email_verified", False)),
        is_placeholder=bool(getattr(user, "is_placeholder", False)),
        is_active=user.is_active,
        created_at=user.created_at,
        preferences=prefs_out,
    )


def _notify_pending_email_invitations(db: Session, user: User) -> None:
    now = datetime.now(timezone.utc)
    pending_invites = (
        db.query(Invitation)
        .filter(Invitation.invited_email == user.email.lower(), Invitation.status == "pending")
        .all()
    )
    for inv in pending_invites:
        exp = inv.expires_at
        if exp is not None and exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp is not None and exp <= now:
            continue
        db.add(
            Notification(
                user_id=user.id,
                group_id=inv.group_id,
                type="invitation",
                title="Pending group invitation",
                message="You have an invitation waiting to join a group on SLATE. Open Groups to accept or decline.",
                link="/groups",
                is_read=False,
            )
        )


@router.get("/providers")
def auth_providers():
    """Return enabled authentication providers (OAuth Client ID is a public identifier)."""
    client_id = get_settings().google_client_id.strip()
    return {
        "email_password_enabled": True,
        "google_enabled": bool(client_id),
        "google_client_id": client_id or None,
    }


def _claim_placeholder_memberships(db: Session, user: User) -> None:
    """When an unregistered member claims their email, accept matching invites and notify them."""
    now = datetime.now(timezone.utc)
    pending_invites = (
        db.query(Invitation)
        .filter(Invitation.invited_email == user.email.lower(), Invitation.status == "pending")
        .all()
    )
    for inv in pending_invites:
        inv.status = "accepted"
        inv.accepted_at = now
        if inv.use_count < inv.max_uses:
            inv.use_count += 1

    memberships = db.query(GroupMember).filter(GroupMember.user_id == user.id).all()
    if memberships:
        gids = [m.group_id for m in memberships]
        groups_map = {g.id: g.name for g in db.query(Group).filter(Group.id.in_(gids)).all()}
        for gid in gids:
            gname = groups_map.get(gid, "a group")
            db.add(
                Notification(
                    user_id=user.id,
                    group_id=gid,
                    type="invitation",
                    title=f"Linked to {gname}",
                    message=f"Your email was already added to '{gname}'. All your shared expenses and balances are now ready.",
                    link=f"/groups/{gid}",
                    is_read=False,
                )
            )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    """Register a new SLATE account and return an access JWT."""
    if payload.password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password and confirmation password do not match.",
        )

    try:
        currency = normalize_currency(payload.preferred_currency)
    except MoneyValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    email_norm = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == email_norm).first()
    if existing and not getattr(existing, "is_placeholder", False):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    if payload.username and payload.username.strip():
        try:
            username = normalize_username(payload.username)
        except UsernameValidationError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
        if not is_username_available(db, username, exclude_user_id=existing.id if existing else None):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Username '@{username}' is already taken. Please choose another.",
            )
    else:
        username = generate_unique_username(db, email_norm)

    if existing and getattr(existing, "is_placeholder", False):
        user = existing
        user.full_name = payload.full_name.strip()
        user.username = username
        user.password_hash = hash_password(payload.password)
        user.country = payload.country.upper()
        user.preferred_currency = currency
        user.auth_provider = "email"
        user.is_placeholder = False
        user.is_active = True
        user.token_version = 1
        db.flush()
        if not user.preferences:
            db.add(
                UserPreference(
                    user_id=user.id,
                    timezone=payload.timezone.strip() or "UTC",
                    language="en",
                    theme="system",
                )
            )
        _claim_placeholder_memberships(db, user)
    else:
        user = User(
            full_name=payload.full_name.strip(),
            username=username,
            email=email_norm,
            password_hash=hash_password(payload.password),
            country=payload.country.upper(),
            preferred_currency=currency,
            is_placeholder=False,
            is_active=True,
            token_version=1,
        )
        db.add(user)
        db.flush()

        prefs = UserPreference(
            user_id=user.id,
            timezone=payload.timezone.strip() or "UTC",
            language="en",
            theme="system",
        )
        db.add(prefs)

        # Notify user if there are pending, non-expired invitations addressed to their email
        _notify_pending_email_invitations(db, user)

    db.commit()
    db.refresh(user)

    token, expires_at = create_access_token(user.id, user.token_version)
    return AuthResponse(access_token=token, expires_at=expires_at, user=serialize_user(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    """Authenticate with email and password and receive a JWT access token."""
    email_norm = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email_norm).first()
    if user and getattr(user, "is_placeholder", False):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="This email was added to a group before registering. Create an account or continue with Google to claim your expenses.",
        )
    if not user or not verify_password(payload.password, user.password_hash):
        if user and getattr(user, "auth_provider", "email") == "google":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="This account signs in with Google. Please click 'Continue with Google' instead.",
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    token, expires_at = create_access_token(user.id, user.token_version)
    return AuthResponse(access_token=token, expires_at=expires_at, user=serialize_user(user))


def _verify_google_access_token(access_token: str, expected_client_id: str) -> dict:
    """Verify an OAuth2 access token from Google's initTokenClient directly with Google servers."""
    import httpx

    with httpx.Client(timeout=10.0) as client:
        info_resp = client.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"access_token": access_token},
        )
        if info_resp.status_code != 200:
            raise ValueError("Invalid or expired Google access token.")
        token_info = info_resp.json()
        aud = str(token_info.get("aud") or token_info.get("azp") or "").strip()
        if aud != expected_client_id:
            raise ValueError("Google access token audience does not match this application.")

        user_resp = client.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if user_resp.status_code != 200:
            raise ValueError("Could not fetch verified Google profile.")
        profile = user_resp.json()
        return {
            "iss": "https://accounts.google.com",
            "sub": profile.get("sub"),
            "email": profile.get("email"),
            "email_verified": profile.get("email_verified") in (True, "true"),
            "name": profile.get("name"),
            "picture": profile.get("picture"),
        }


@router.post("/google", response_model=AuthResponse)
def login_with_google(payload: GoogleAuthRequest, db: Session = Depends(get_db)):
    """Verify a Google ID token OR OAuth2 access token cryptographically and sign in/register."""
    client_id = get_settings().google_client_id.strip()
    if not client_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Google Sign-In is not configured yet. Set GOOGLE_CLIENT_ID in the backend "
                "environment variables (Render / backend/.env)."
            ),
        )

    credential = (payload.credential or "").strip()
    access_token = (payload.access_token or "").strip()
    if not credential and not access_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either a Google credential ID token or OAuth2 access_token.",
        )

    try:
        if credential:
            from google.auth.transport import requests as google_requests
            from google.oauth2 import id_token as google_id_token

            idinfo = google_id_token.verify_oauth2_token(
                credential,
                google_requests.Request(),
                client_id,
            )
        else:
            idinfo = _verify_google_access_token(access_token, client_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Google sign-in token.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not verify Google sign-in token ({exc.__class__.__name__}).",
        ) from exc

    if idinfo.get("iss") not in GOOGLE_ISSUERS:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unexpected Google token issuer.",
        )
    if not idinfo.get("email_verified"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your Google email address must be verified to sign in.",
        )

    google_sub = str(idinfo.get("sub") or "").strip()
    email_norm = str(idinfo.get("email") or "").strip().lower()
    full_name = str(idinfo.get("name") or email_norm.split("@")[0]).strip()[:120]
    picture_url = str(idinfo.get("picture") or "").strip()[:500] or None

    if not google_sub or not email_norm:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google token did not include required account details.",
        )

    user = db.query(User).filter(User.google_sub == google_sub).first()
    if not user:
        user = db.query(User).filter(User.email == email_norm).first()

    if user:
        if getattr(user, "is_placeholder", False):
            user.full_name = full_name
            user.google_sub = google_sub
            user.auth_provider = "google"
            user.email_verified = True
            user.is_placeholder = False
            user.is_active = True
            if not user.username:
                user.username = generate_unique_username(db, email_norm)
            if not user.avatar_url and picture_url:
                user.avatar_url = picture_url
            db.flush()
            if not user.preferences:
                tz = (payload.timezone or "UTC").strip()[:64] or "UTC"
                db.add(UserPreference(user_id=user.id, timezone=tz, language="en", theme="system"))
            _claim_placeholder_memberships(db, user)
            db.commit()
            db.refresh(user)
        else:
            if not user.is_active:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="This account has been deactivated.",
                )
            # Safely link existing verified email account to Google identity
            if not user.google_sub:
                user.google_sub = google_sub
            if not user.username:
                user.username = generate_unique_username(db, email_norm)
            user.email_verified = True
            if not user.avatar_url and picture_url:
                user.avatar_url = picture_url
            db.commit()
            db.refresh(user)
    else:
        country = (payload.country or "IN").strip().upper()[:2]
        raw_currency = (payload.preferred_currency or "INR").strip().upper()
        try:
            currency = normalize_currency(raw_currency)
        except MoneyValidationError:
            currency = "INR"
        tz = (payload.timezone or "UTC").strip()[:64] or "UTC"

        # Assign an unusable random scrypt hash for Google-only accounts
        user = User(
            full_name=full_name,
            username=generate_unique_username(db, email_norm),
            email=email_norm,
            password_hash=hash_password(secrets.token_urlsafe(48)),
            country=country,
            preferred_currency=currency,
            avatar_url=picture_url,
            auth_provider="google",
            google_sub=google_sub,
            email_verified=True,
            is_active=True,
            token_version=1,
        )
        db.add(user)
        db.flush()

        db.add(UserPreference(user_id=user.id, timezone=tz, language="en", theme="system"))
        _notify_pending_email_invitations(db, user)
        db.commit()
        db.refresh(user)

    token, expires_at = create_access_token(user.id, user.token_version)
    return AuthResponse(access_token=token, expires_at=expires_at, user=serialize_user(user))


@router.post("/logout")
def logout(user: User = Depends(require_jwt_user), db: Session = Depends(get_db)):
    """Invalidate all currently issued JWT sessions for the authenticated user."""
    user.token_version = (user.token_version or 1) + 1
    db.commit()
    return {"message": "Signed out successfully. Active sessions invalidated."}


@router.post("/change-password", response_model=AuthResponse)
def change_password(
    payload: ChangePasswordRequest,
    user: User = Depends(require_jwt_user),
    db: Session = Depends(get_db),
):
    """Change the user's password and rotate session tokens."""
    if getattr(user, "auth_provider", "email") == "google":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This account signs in with Google. Manage your password through your Google Account.",
        )
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    if payload.new_password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password and confirmation password do not match.",
        )
    if payload.new_password == payload.current_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from your current password.",
        )

    user.password_hash = hash_password(payload.new_password)
    user.token_version = (user.token_version or 1) + 1
    db.commit()
    db.refresh(user)

    token, expires_at = create_access_token(user.id, user.token_version)
    return AuthResponse(access_token=token, expires_at=expires_at, user=serialize_user(user))
