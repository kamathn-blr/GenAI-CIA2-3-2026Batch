from fastapi import APIRouter, Depends
from app.core.security import get_current_user
from app.schemas.analysis import AnalysisPendingResponse
from app.services.mock_ai_service import analysis_pending

router = APIRouter(prefix="/api/v1/policies", tags=["analysis"])

@router.get("/{policy_id}/analysis", response_model=AnalysisPendingResponse)
async def get_analysis(policy_id: str, _: dict = Depends(get_current_user)):
    analysis_pending(policy_id)

@router.post("/{policy_id}/reanalyze", response_model=AnalysisPendingResponse)
async def reanalyze(policy_id: str, _: dict = Depends(get_current_user)):
    analysis_pending(policy_id)
