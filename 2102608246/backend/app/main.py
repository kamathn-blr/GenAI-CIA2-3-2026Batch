"""SLATE FastAPI application entry point."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import UPLOADS_DIR, get_settings
from app.core.rate_limit import rate_limiter
from app.database import init_db
from app.services.ai_service import warmup_gemini_client
from app.routers import (
    ai,
    api_keys,
    auth,
    balances,
    currencies,
    dashboard,
    expenses,
    groups,
    notifications,
    settlements,
    users,
)

logger = logging.getLogger("slate")
settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    init_db()
    warmup_gemini_client()
    yield


app = FastAPI(
    title=settings.app_title,
    version=settings.app_version,
    description=(
        f"**{settings.app_name}** — *{settings.app_tagline}*\n\n"
        "Global Group Expense Splitting and Settlement Management REST API.\n\n"
        "### Authentication\n"
        "- **User Sessions (Web App):** `Authorization: Bearer <jwt_access_token>` (from `/api/auth/login` or `/api/auth/register`)\n"
        "- **External Applications (Developer API Keys):** `X-API-Key: sl_live_...` (generated in Settings / API Keys)\n\n"
        "### Financial Precision Guarantee\n"
        "All monetary values are stored and calculated in **exact integer minor currency units** with "
        "deterministic decimal arithmetic. Balances are computed per ISO 4217 currency ledger with "
        "strict zero-sum reconciliation."
    ),
    openapi_tags=[
        {"name": "Authentication", "description": "Register, login, logout, and password management."},
        {"name": "Users", "description": "User profile, avatar, and international preferences."},
        {"name": "Groups", "description": "Group CRUD, member permissions, invitations, and activity logs."},
        {"name": "Expenses", "description": "Expenses with 5 exact splitting methods and FX snapshots."},
        {"name": "Balances", "description": "Deterministic ledger balances and debt simplification."},
        {"name": "Settlements", "description": "Settlement tracking and immutable audit records."},
        {"name": "Dashboard & Analytics", "description": "Real-time summaries, charts, and global search."},
        {"name": "Currencies", "description": "ISO 4217 currencies and verified live exchange rates."},
        {"name": "SLATE AI", "description": "Google Gemini API financial assistant using verified backend data."},
        {"name": "API Keys", "description": "Developer API key lifecycle management."},
        {"name": "Notifications", "description": "In-app notifications center."},
    ],
    lifespan=lifespan,
)

def _get_client_ip(request: Request) -> str:
    """Resolve client IP cleanly behind reverse proxies (e.g. Render), falling back to socket host."""
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        first_ip = forwarded.split(",", 1)[0].strip()
        if first_ip:
            return first_ip
    real_ip = request.headers.get("x-real-ip", "").strip()
    if real_ip:
        return real_ip
    return request.client.host if request.client else "unknown"


@app.middleware("http")
async def security_and_rate_limit_middleware(request: Request, call_next):
    # Global lightweight IP rate limiting (skip CORS preflight, health, and docs)
    path = request.url.path
    if request.method != "OPTIONS" and path.startswith("/api/") and not path.startswith("/api/health"):
        client_ip = _get_client_ip(request)
        allowed, remaining, retry_after = rate_limiter.check(
            f"ip:{client_ip}", settings.rate_limit_requests_per_minute
        )
        if not allowed:
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={"error": "rate_limited", "detail": "Too many requests. Please slow down."},
                headers={"Retry-After": str(retry_after)},
            )
    else:
        remaining = None

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if remaining is not None:
        response.headers["X-RateLimit-Remaining"] = str(remaining)
    return response


# Add CORSMiddleware AFTER http middleware so it runs outermost (handles OPTIONS preflight
# and attaches Access-Control-Allow-Origin headers even on 429/500 responses).
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.get_cors_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-API-Key", "Accept"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": "http_error", "status_code": exc.status_code, "detail": exc.detail},
        headers=exc.headers,
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    clean_errors = []
    for err in exc.errors():
        loc = ".".join(str(x) for x in err.get("loc", []) if x != "body")
        clean_errors.append({"field": loc, "message": err.get("msg", "Invalid value")})
    first_msg = clean_errors[0]["message"] if clean_errors else "Invalid request payload."
    if clean_errors and clean_errors[0]["field"]:
        first_msg = f"{clean_errors[0]['field']}: {first_msg}"
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"error": "validation_error", "detail": first_msg, "errors": clean_errors},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception):
    logger.exception("Unhandled server exception: %s", exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"error": "server_error", "detail": "An unexpected internal error occurred."},
    )


UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

# Mount routers
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(groups.router)
app.include_router(expenses.router)
app.include_router(balances.router)
app.include_router(settlements.router)
app.include_router(dashboard.router)
app.include_router(currencies.router)
app.include_router(api_keys.router)
app.include_router(notifications.router)
app.include_router(ai.router)


@app.get("/", tags=["Health"])
def root():
    return {
        "name": settings.app_name,
        "tagline": settings.app_tagline,
        "version": settings.app_version,
        "docs": "/docs",
        "openapi": "/openapi.json",
    }


@app.get("/health", tags=["Health"])
@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "app": settings.app_name,
        "environment": settings.environment,
        "version": settings.app_version,
    }
