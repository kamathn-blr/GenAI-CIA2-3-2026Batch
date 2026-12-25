import os
from pathlib import Path

from dotenv import load_dotenv


BACKEND_ENV_PATH = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(BACKEND_ENV_PATH)

DEFAULT_CORS_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
)
DEFAULT_MAX_DOCUMENT_SIZE_BYTES = 4 * 1024 * 1024
DEFAULT_GEMINI_TIMEOUT_SECONDS = 45


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_origins(value: str | None) -> list[str]:
    if not value:
        return list(DEFAULT_CORS_ORIGINS)
    return [origin.strip() for origin in value.split(",") if origin.strip()]


def _parse_positive_int(value: str | None, default: int) -> int:
    try:
        parsed = int(value) if value is not None else default
    except ValueError:
        return default
    return parsed if parsed > 0 else default


def _document_storage_path() -> Path:
    backend_root = Path(__file__).resolve().parents[1]
    configured_path = os.getenv("DOCUMENT_STORAGE_PATH")
    if not configured_path:
        return backend_root / "uploads" / "documents"

    path = Path(configured_path).expanduser()
    return path if path.is_absolute() else backend_root / path


def load_config() -> dict[str, object]:
    """Read runtime settings from environment variables."""
    return {
        "DEBUG": _parse_bool(os.getenv("FLASK_DEBUG")),
        "SECRET_KEY": os.getenv("SECRET_KEY") or None,
        "CORS_ORIGINS": _parse_origins(os.getenv("CORS_ORIGINS")),
        "MAX_DOCUMENT_SIZE_BYTES": _parse_positive_int(
            os.getenv("MAX_DOCUMENT_SIZE_BYTES"),
            DEFAULT_MAX_DOCUMENT_SIZE_BYTES,
        ),
        "DOCUMENT_STORAGE_PATH": _document_storage_path(),
        "SUPABASE_URL": os.getenv("SUPABASE_URL", "").rstrip("/"),
        "SUPABASE_PUBLISHABLE_KEY": os.getenv("SUPABASE_PUBLISHABLE_KEY", ""),
        "SUPABASE_STORAGE_BUCKET": os.getenv("SUPABASE_STORAGE_BUCKET", "policy-documents"),
        "EXTERNAL_API_KEY": os.getenv("EXTERNAL_API_KEY", "").strip(),
        "GEMINI_API_KEY": os.getenv("GEMINI_API_KEY", "").strip(),
        "GEMINI_MODEL": os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite",
        "GEMINI_TIMEOUT_SECONDS": _parse_positive_int(
            os.getenv("GEMINI_TIMEOUT_SECONDS"),
            DEFAULT_GEMINI_TIMEOUT_SECONDS,
        ),
    }
