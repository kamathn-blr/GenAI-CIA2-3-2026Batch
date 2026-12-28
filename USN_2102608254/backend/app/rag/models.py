from pydantic import BaseModel, Field

class RetrievedChunk(BaseModel):
    chunk_id: str
    document_id: str
    page_number: int = Field(ge=1)
    section: str | None = None
    text: str
    relevance_score: float | None = None

class RagCitation(BaseModel):
    document_id: str
    page_number: int = Field(ge=1)
    chunk_id: str
    quote: str = Field(min_length=1)

class RagAnswer(BaseModel):
    answer: str
    status: str
    citations: list[RagCitation] = Field(default_factory=list)
