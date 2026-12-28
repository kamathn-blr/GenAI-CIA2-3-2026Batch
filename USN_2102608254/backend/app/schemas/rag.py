from pydantic import BaseModel, Field
from app.document_intelligence.models import DocumentPage

class RagIndexRequest(BaseModel):
    document_id: str = Field(min_length=1, max_length=200)
    pages: list[DocumentPage] = Field(min_length=1, max_length=500)

class RagIndexResponse(BaseModel):
    document_id: str
    indexed_chunks: int
    status: str = "indexed"
