import logging
from fastapi import UploadFile
from app.core.config import get_settings
from app.core.errors import AppError
from app.database.supabase_client import get_supabase

logger = logging.getLogger(__name__)

async def read_validated_pdf(upload: UploadFile) -> bytes:
    settings = get_settings()
    filename = (upload.filename or "").lower()
    if not filename.endswith(".pdf"):
        raise AppError(415, "INVALID_FILE_TYPE", "Only .pdf files are accepted.")
    if upload.content_type not in (None, "application/pdf", "application/octet-stream"):
        raise AppError(415, "INVALID_FILE_TYPE", "The uploaded file must have PDF content type.")
    data = bytearray()
    while True:
        chunk = await upload.read(1024 * 1024)
        if not chunk:
            break
        data.extend(chunk)
        if len(data) > settings.max_pdf_size_bytes:
            raise AppError(413, "FILE_TOO_LARGE", f"PDFs must be {settings.max_pdf_size_mb} MB or smaller.")
    if not data.startswith(b"%PDF-"):
        raise AppError(415, "INVALID_PDF", "The file signature is not a valid PDF.")
    return bytes(data)

def upload_to_supabase(content: bytes, storage_path: str) -> str:
    settings = get_settings()
    try:
        get_supabase().storage.from_(settings.supabase_storage_bucket).upload(storage_path, content, {"content-type": "application/pdf", "upsert": "false"})
    except Exception as exc:
        logger.exception("Supabase upload failed")
        raise AppError(502, "STORAGE_UPLOAD_FAILED", "The PDF could not be stored.") from exc
    return storage_path
