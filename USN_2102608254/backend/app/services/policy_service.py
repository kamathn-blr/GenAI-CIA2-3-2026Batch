import logging
from datetime import datetime, timezone
from uuid import uuid4

from app.core.errors import AppError
from app.database.supabase_client import get_supabase

logger = logging.getLogger(__name__)

def save_policy_metadata(*, user_id: str, file_name: str, storage_path: str, page_count: int, text_length: int) -> dict:
    record = {
        "id": str(uuid4()), "user_id": user_id, "file_name": file_name,
        "storage_path": storage_path, "status": "uploaded", "page_count": page_count,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        response = get_supabase().table("policies").insert(record).execute()
    except Exception as exc:
        logger.exception("Could not persist policy metadata")
        raise AppError(502, "DATABASE_WRITE_FAILED", "The policy metadata could not be saved.") from exc
    return response.data[0] if response.data else record
