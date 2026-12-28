from pydantic import BaseModel, Field

class AnalysisPendingResponse(BaseModel):
    policy_id: str
    status: str = "not_implemented"
    message: str

class ComparisonRequest(BaseModel):
    policy_ids: list[str] = Field(min_length=2, max_length=5)

class ChatRequest(BaseModel):
    policy_id: str
    question: str = Field(min_length=2, max_length=2000)

class ReportRequest(BaseModel):
    policy_id: str | None = None
    comparison_id: str | None = None
