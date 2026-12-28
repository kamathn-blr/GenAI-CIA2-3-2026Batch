from fastapi import APIRouter, Depends
from starlette.concurrency import run_in_threadpool

from app.core.security import get_current_user
from app.schemas.dashboard import DashboardSummaryResponse
from app.services.dashboard_service import build_dashboard_summary

router = APIRouter(prefix="/api/v1/dashboard", tags=["dashboard"])

@router.get("/summary", response_model=DashboardSummaryResponse)
async def dashboard_summary(user: dict = Depends(get_current_user)) -> DashboardSummaryResponse:
    data = await run_in_threadpool(build_dashboard_summary, user["id"])
    return DashboardSummaryResponse.model_validate(data)
