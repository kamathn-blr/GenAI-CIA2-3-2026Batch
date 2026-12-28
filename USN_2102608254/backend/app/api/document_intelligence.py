from fastapi import APIRouter, Depends, File, UploadFile

from app.core.security import get_current_user
from app.document_intelligence.engine import DocumentIntelligenceEngine
from app.document_intelligence.models import DocumentExtractionResult
from app.services.storage_service import read_validated_pdf
from app.utils.names import original_filename

router = APIRouter(prefix="/api/v1/document-intelligence", tags=["document intelligence"])

@router.post("/extract", response_model=DocumentExtractionResult)
async def extract_insurance_policy(file: UploadFile = File(...), _: dict = Depends(get_current_user)) -> DocumentExtractionResult:
    content = await read_validated_pdf(file)
    return DocumentIntelligenceEngine().process(content, original_filename(file.filename))
