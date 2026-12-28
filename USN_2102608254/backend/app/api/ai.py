from fastapi import APIRouter, Depends
from starlette.concurrency import run_in_threadpool

from app.core.security import get_current_user
from app.schemas.ai import ComparisonExplanation, ComparisonExplanationRequest, ExplanationRequest, PolicyExplanation, PolicySummary, SummaryRequest
from app.services.gemini_service import GeminiService

router = APIRouter(prefix="/api/v1/ai", tags=["gemini AI"])

@router.post("/policy/summary", response_model=PolicySummary)
async def summarize_policy(payload: SummaryRequest, _: dict = Depends(get_current_user)):
    return await run_in_threadpool(GeminiService().summarize_policy, payload.chunks)

@router.post("/policy/explain", response_model=PolicyExplanation)
async def explain_policy(payload: ExplanationRequest, _: dict = Depends(get_current_user)):
    return await run_in_threadpool(GeminiService().explain_policy, payload.question, payload.chunks)

@router.post("/policies/compare", response_model=ComparisonExplanation)
async def explain_comparison(payload: ComparisonExplanationRequest, _: dict = Depends(get_current_user)):
    return await run_in_threadpool(GeminiService().explain_comparison, payload.policy_a, payload.policy_b)
