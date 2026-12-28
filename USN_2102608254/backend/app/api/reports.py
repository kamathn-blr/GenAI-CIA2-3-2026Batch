from fastapi import APIRouter, Depends
from fastapi.responses import Response

from app.core.security import get_current_user
from app.schemas.report import ComparisonReportRequest, PolicyReportRequest
from app.services.report_service import generate_comparison_report, generate_policy_report

router = APIRouter(prefix="/api/v1/reports", tags=["reports"])

@router.post("/policy", response_class=Response)
async def policy_report(payload: PolicyReportRequest, _: dict = Depends(get_current_user)):
    pdf = generate_policy_report(payload.policy)
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="insureai-{payload.policy.policy_id}.pdf"'})

@router.post("/comparison", response_class=Response)
async def comparison_report(payload: ComparisonReportRequest, _: dict = Depends(get_current_user)):
    pdf = generate_comparison_report(payload.comparison)
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": 'attachment; filename="insureai-comparison.pdf"'})
