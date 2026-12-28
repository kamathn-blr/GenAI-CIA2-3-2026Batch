import logging
from functools import lru_cache

from supabase import Client, create_client

from app.core.config import get_settings
from app.core.errors import AppError

logger = logging.getLogger(__name__)

@lru_cache
def get_supabase() -> Client:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_service_role_key:
        raise AppError(503, "SUPABASE_NOT_CONFIGURED", "Supabase server credentials are not configured.")
    # The service-role key is used only inside the backend and must never reach the browser.
    return create_client(settings.supabase_url, settings.supabase_service_role_key)

def supabase_is_configured() -> bool:
    settings = get_settings()
    return bool(settings.supabase_url and settings.supabase_service_role_key)
