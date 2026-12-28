from enum import Enum
from pydantic import BaseModel, Field

from app.document_intelligence.models import EvidenceField, PolicyExtraction

class ComparisonAssessment(str, Enum):
    BETTER = "better"
    WORSE = "worse"
    EQUIVALENT = "equivalent"
    DIFFERENT = "different"
    UNCLEAR = "unclear"
    NOT_FOUND = "not found"

class ComparisonPolicy(BaseModel):
    policy_id: str = Field(min_length=1, max_length=200)
    policy_name: str = Field(min_length=1, max_length=300)
    extraction: PolicyExtraction

class ComparisonRequest(BaseModel):
    policies: list[ComparisonPolicy] = Field(min_length=2, max_length=5)
    evaluation_method: str | None = Field(default=None, max_length=1000)

class ComparisonValue(BaseModel):
    policy_id: str
    policy_name: str
    evidence: EvidenceField
    numeric_value: float | None = None
    unit: str | None = None

class ComparisonFieldResult(BaseModel):
    field_key: str
    label: str
    comparison_type: str
    direction: str | None = None
    values: list[ComparisonValue]
    assessments: dict[str, ComparisonAssessment]
    tradeoff_explanation: str
    evidence_complete: bool

class ComparisonResponse(BaseModel):
    comparison_id: str
    policies: list[ComparisonPolicy]
    fields: list[ComparisonFieldResult]
    chart_data: list[dict]
    overall_winner: None = None
    evaluation_method: str | None = None
    disclaimer: str = "This comparison shows evidence-backed differences. It does not select an overall winner."
