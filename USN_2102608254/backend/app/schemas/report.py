from pydantic import BaseModel, Field

from app.document_intelligence.models import EvidenceField, PolicyExtraction
from app.schemas.comparison import ComparisonResponse

class ReportPolicy(BaseModel):
    policy_id: str = Field(min_length=1, max_length=200)
    policy_name: str = Field(min_length=1, max_length=300)
    provider: str | None = None
    policy_type: str | None = None
    summary: str | None = None
    extraction: PolicyExtraction

class PolicyReportRequest(BaseModel):
    policy: ReportPolicy

class ComparisonReportRequest(BaseModel):
    comparison: ComparisonResponse
