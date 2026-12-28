from fastapi import APIRouter, Depends
from starlette.concurrency import run_in_threadpool
from app.core.security import get_current_user
from app.schemas.comparison import ComparisonRequest, ComparisonResponse
from app.services.comparison_service import compare_policies

router = APIRouter(prefix="/api/v1/comparisons", tags=["comparisons"])

@router.post("", response_model=ComparisonResponse)
async def compare_policy_set(payload: ComparisonRequest, _: dict = Depends(get_current_user)):
    return await run_in_threadpool(compare_policies, payload.policies, payload.evaluation_method)
