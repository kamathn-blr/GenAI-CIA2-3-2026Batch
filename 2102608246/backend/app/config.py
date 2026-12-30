"""SLATE backend application configuration."""
from __future__ import annotations

import os
import secrets
from functools import lru_cache
from pathlib import Path
from typing import List

from dotenv import dotenv_values
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
UPLOADS_DIR = BASE_DIR / "uploads"


class Settings(BaseSettings):
    """Runtime settings loaded from environment variables and optional .env file."""

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "SLATE"
    app_title: str = "SLATE — Group Expense Splitting and Settlement Management API"
    app_tagline: str = "Split Fair. Settle Smart. Anywhere."
    app_version: str = "1.0.0"
    environment: str = "development"

    # Database: SQLite locally, PostgreSQL in production (postgresql+psycopg://...)
    database_url: str = f"sqlite:///{(DATA_DIR / 'slate.db').as_posix()}"

    # Security
    secret_key: str = ""
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440  # 24 hours

    # CORS / URLs
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    frontend_url: str = "http://localhost:5173"

    # Google Gemini AI (Backend only)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_timeout_seconds: float = 30.0

    # Google Sign-In (OAuth 2.0 Client ID — public identifier, NOT a secret)
    google_client_id: str = ""

    # Currency Exchange Rate API
    exchange_rate_provider: str = "open_er_api"  # open_er_api | frankfurter | exchangerate_api
    exchange_rate_api_key: str = ""
    exchange_rate_cache_ttl_seconds: int = 3600
    exchange_rate_timeout_seconds: float = 10.0

    # Rate Limiting (sliding window per minute)
    rate_limit_requests_per_minute: int = 240
    api_key_rate_limit_per_minute: int = 60
    ai_rate_limit_per_minute: int = 20

    # Outbound email for group invitations (optional: Resend API or SMTP)
    email_provider: str = "auto"  # auto | resend | smtp | disabled
    email_from: str = ""  # e.g. "SLATE <invites@yourdomain.com>" or "you@gmail.com"
    email_timeout_seconds: float = 8.0
    resend_api_key: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = True
    smtp_use_ssl: bool = False

    # Uploads
    max_avatar_bytes: int = 2 * 1024 * 1024  # 2 MB

    def resolved_email_provider(self) -> str | None:
        """Return active email provider ('resend' or 'smtp'), or None if unconfigured/disabled."""
        mode = (self.email_provider or "auto").strip().lower()
        if mode == "disabled":
            return None
        has_resend = bool(self.resend_api_key.strip())
        has_smtp = bool(self.smtp_host.strip())
        if mode == "resend":
            return "resend" if has_resend else None
        if mode == "smtp":
            return "smtp" if has_smtp else None
        if has_resend:
            return "resend"
        if has_smtp:
            return "smtp"
        return None

    def get_cors_origins(self) -> List[str]:
        origins = [item.strip().rstrip("/") for item in self.cors_origins.split(",") if item.strip()]
        return origins or ["http://localhost:5173"]

    def get_normalized_database_url(self) -> str:
        url = self.database_url.strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://") :]
        if url.startswith("postgresql://") and "+psycopg" not in url and "+asyncpg" not in url:
            return "postgresql+psycopg://" + url[len("postgresql://") :]
        if url.startswith("sqlite:///./") or url.startswith("sqlite:///.\\"):
            rel_path = url[len("sqlite:///./") :].replace("\\", "/")
            abs_path = (BASE_DIR / rel_path).resolve()
            return f"sqlite:///{abs_path.as_posix()}"
        return url

    def resolved_gemini_api_key(self) -> str:
        """Return GEMINI_API_KEY, preferring backend/.env in local development over stale OS env vars."""
        if self.environment.lower() == "development":
            env_file = BASE_DIR / ".env"
            if env_file.exists():
                file_key = (dotenv_values(env_file).get("GEMINI_API_KEY") or "").strip()
                if file_key:
                    return file_key
        return self.gemini_api_key.strip()

    def resolved_secret_key(self) -> str:
        if self.secret_key and self.secret_key != "replace-with-a-long-random-secret-key-min-32-chars":
            return self.secret_key
        if self.environment.lower() == "production":
            raise RuntimeError("SECRET_KEY must be explicitly set to a strong value in production.")
        # Persist a generated dev secret locally so restarts keep sessions valid during dev.
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        dev_key_file = DATA_DIR / ".dev_secret_key"
        if dev_key_file.exists():
            return dev_key_file.read_text(encoding="utf-8").strip()
        generated = secrets.token_urlsafe(48)
        dev_key_file.write_text(generated, encoding="utf-8")
        try:
            os.chmod(dev_key_file, 0o600)
        except OSError:
            pass
        return generated


@lru_cache
def get_settings() -> Settings:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    return Settings()
