from pydantic import BaseModel, Field
from app.document_intelligence.models import DocumentChunk

class PolicySummary(BaseModel):
    summary: str
    key_points: list[str] = Field(default_factory=list)
    source_pages: list[int] = Field(default_factory=list)
    status: str

class PolicyExplanation(BaseModel):
    answer: str
    source_pages: list[int] = Field(default_factory=list)
    supporting_quotes: list[str] = Field(default_factory=list)
    status: str

class ComparisonDifference(BaseModel):
    category: str
    policy_a: str
    policy_b: str
    source_pages: list[int] = Field(default_factory=list)

class ComparisonExplanation(BaseModel):
    summary: str
    differences: list[ComparisonDifference] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    status: str

class SummaryRequest(BaseModel):
    chunks: list[DocumentChunk] = Field(min_length=1, max_length=200)

class ExplanationRequest(BaseModel):
    question: str = Field(min_length=2, max_length=2000)
    chunks: list[DocumentChunk] = Field(min_length=1, max_length=200)

class ComparisonExplanationRequest(BaseModel):
    policy_a: list[DocumentChunk] = Field(min_length=1, max_length=200)
    policy_b: list[DocumentChunk] = Field(min_length=1, max_length=200)
