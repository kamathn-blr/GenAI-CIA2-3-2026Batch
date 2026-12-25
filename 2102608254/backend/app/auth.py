from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from functools import wraps
from typing import Callable, TypeVar
from uuid import UUID

import jwt
from flask import current_app, g, request

from app.utils.responses import error_response

F = TypeVar("F", bound=Callable)


class AuthenticationError(Exception):
    def __init__(self, message: str = "The access token is invalid or expired.", category: str = "token_invalid") -> None:
        super().__init__(message)
        self.category = category


class SupabaseJWTVerifier:
    """Verify Supabase access tokens against project issuer and signing keys."""

    def __init__(self, project_url: str, publishable_key: str) -> None:
        self.project_url = project_url.rstrip("/")
        self.publishable_key = publishable_key
        self.issuer = f"{self.project_url}/auth/v1" if self.project_url else ""
        self._jwks = None

    def verify(self, token: str) -> str:
        if not self.project_url or not self.publishable_key:
            raise RuntimeError("Supabase authentication is not configured.")
        try:
            header = jwt.get_unverified_header(token)
        except jwt.PyJWTError:
            raise AuthenticationError(category="token_malformed") from None

        algorithm = header.get("alg")
        if algorithm == "HS256":
            return self._verify_legacy_hs256(token)
        if algorithm not in {"ES256", "RS256", "EdDSA"}:
            raise AuthenticationError("The access token uses an unsupported signing algorithm.", "unsupported_algorithm")

        try:
            if self._jwks is None:
                self._jwks = jwt.PyJWKClient(f"{self.project_url}/auth/v1/.well-known/jwks.json")
            signing_key = self._jwks.get_signing_key_from_jwt(token).key
            claims = jwt.decode(
                token,
                signing_key,
                algorithms=[algorithm],
                audience="authenticated",
                issuer=self.issuer,
                options={"require": ["exp", "sub", "iss", "aud"]},
            )
        except jwt.ExpiredSignatureError:
            raise AuthenticationError(category="token_expired") from None
        except jwt.InvalidIssuerError:
            raise AuthenticationError(category="issuer_mismatch") from None
        except jwt.InvalidAudienceError:
            raise AuthenticationError(category="audience_mismatch") from None
        except jwt.InvalidSignatureError:
            raise AuthenticationError(category="signature_invalid") from None
        except jwt.MissingRequiredClaimError:
            raise AuthenticationError(category="required_claim_missing") from None
        except jwt.PyJWKClientConnectionError:
            raise AuthenticationError(category="jwks_unavailable") from None
        except jwt.PyJWKClientError:
            category = "signing_key_id_missing" if not header.get("kid") else "signing_key_not_found"
            raise AuthenticationError(category=category) from None
        except jwt.PyJWTError:
            raise AuthenticationError(category="token_invalid") from None

        try:
            return str(UUID(claims["sub"]))
        except (ValueError, KeyError, TypeError):
            raise AuthenticationError(category="subject_invalid") from None

    def _verify_legacy_hs256(self, token: str) -> str:
        req = urllib.request.Request(
            f"{self.project_url}/auth/v1/user",
            headers={"apikey": self.publishable_key, "Authorization": f"Bearer {token}"},
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as response:
                user = json.loads(response.read().decode("utf-8"))
            return str(UUID(user["id"]))
        except urllib.error.HTTPError as error:
            category = "auth_server_rejected" if error.code in (401, 403) else "auth_server_unavailable"
            raise AuthenticationError(category=category) from None
        except (urllib.error.URLError, TimeoutError, OSError):
            raise AuthenticationError(category="auth_server_unavailable") from None
        except (ValueError, KeyError, TypeError, json.JSONDecodeError):
            raise AuthenticationError(category="auth_server_invalid_response") from None


def _safe_token_diagnostics(token: str, expected_issuer: str) -> dict[str, str]:
    """Return non-secret validation metadata; never return claims or token contents."""
    result = {
        "algorithm": "unknown",
        "kid_present": "unknown",
        "issuer_match": "unknown",
        "audience_match": "unknown",
        "expiry_state": "unknown",
    }
    try:
        header = jwt.get_unverified_header(token)
        algorithm = header.get("alg")
        result["algorithm"] = algorithm if algorithm in {"HS256", "ES256", "RS256", "EdDSA"} else "other"
        result["kid_present"] = str(bool(header.get("kid"))).lower()
        claims = jwt.decode(
            token,
            options={
                "verify_signature": False,
                "verify_exp": False,
                "verify_aud": False,
                "verify_iss": False,
            },
        )
    except jwt.PyJWTError:
        return result

    issuer = claims.get("iss")
    result["issuer_match"] = str(isinstance(issuer, str) and issuer == expected_issuer).lower()
    audience = claims.get("aud")
    result["audience_match"] = str(
        audience == "authenticated"
        or isinstance(audience, (list, tuple)) and "authenticated" in audience
    ).lower()
    expiry = claims.get("exp")
    if isinstance(expiry, (int, float)) and not isinstance(expiry, bool):
        remaining = expiry - time.time()
        result["expiry_state"] = "expired" if remaining <= 0 else "near_expiry" if remaining <= 60 else "valid_window"
    else:
        result["expiry_state"] = "missing_or_invalid"
    return result


def require_authenticated(view: F) -> F:
    @wraps(view)
    def wrapped(*args, **kwargs):
        authorization = request.headers.get("Authorization", "")
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token.strip():
            return error_response("authentication_required", "A valid bearer access token is required.", 401)
        verifier: SupabaseJWTVerifier = current_app.extensions["supabase_jwt_verifier"]
        try:
            g.user_id = verifier.verify(token.strip())
        except RuntimeError as error:
            return error_response("authentication_not_configured", str(error), 503)
        except AuthenticationError as error:
            diagnostic = _safe_token_diagnostics(token.strip(), getattr(verifier, "issuer", ""))
            current_app.logger.warning(
                "supabase_auth_failure category=%s algorithm=%s kid_present=%s issuer_match=%s audience_match=%s expiry_state=%s",
                error.category,
                diagnostic["algorithm"],
                diagnostic["kid_present"],
                diagnostic["issuer_match"],
                diagnostic["audience_match"],
                diagnostic["expiry_state"],
            )
            return error_response("authentication_failed", str(error), 401)
        g.access_token = token.strip()
        diagnostic = _safe_token_diagnostics(token.strip(), getattr(verifier, "issuer", ""))
        current_app.logger.info(
            "authentication_verified method=%s route=%s authenticated=true algorithm=%s expiry_state=%s",
            request.method,
            request.url_rule.rule if request.url_rule else "unmatched",
            diagnostic["algorithm"],
            diagnostic["expiry_state"],
        )
        return view(*args, **kwargs)

    return wrapped  # type: ignore[return-value]
