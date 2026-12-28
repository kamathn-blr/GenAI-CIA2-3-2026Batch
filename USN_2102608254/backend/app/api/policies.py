import logging
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, File, UploadFile

from app.core.security import get_current_user
from app.schemas.common import PolicyUploadResponse
from app.services.pdf_service import extract_pdf_text
from app.services.policy_service import save_policy_metadata
from app.services.storage_service import read_validated_pdf, upload_to_supabase
from app.utils.names import original_filename

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/policies", tags=["policies"])

@router.post("/upload", response_model=PolicyUploadResponse, status_code=201)
async def upload_policy(file: UploadFile = File(...), user: dict = Depends(get_current_user)) -> PolicyUploadResponse:
    content = await read_validated_pdf(file)
    extracted = extract_pdf_text(content)
    policy_id = str(uuid4())
    safe_path = f"{user['id']}/{policy_id}.pdf"
    upload_to_supabase(content, safe_path)
    display_name = original_filename(file.filename)
    saved = save_policy_metadata(user_id=user["id"], file_name=display_name, storage_path=safe_path, page_count=extracted["page_count"], text_length=len(extracted["text"]))
    return PolicyUploadResponse(policy_id=saved["id"], file_name=saved["file_name"], status=saved["status"], page_count=saved["page_count"], text_length=extracted["text"].__len__(), storage_path=saved["storage_path"], uploaded_at=datetime.fromisoformat(saved["created_at"].replace("Z", "+00:00")))
