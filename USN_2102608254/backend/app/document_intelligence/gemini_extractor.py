from app.document_intelligence.models import DocumentChunk, PolicyExtraction
from app.services.gemini_service import GeminiService

class GeminiPolicyExtractor:
    def __init__(self, api_key: str | None = None, model: str | None = None):
        self.service = GeminiService()
        if api_key:
            self.service.api_key = api_key
        if model:
            self.service.model = model

    def extract(self, chunks: list[DocumentChunk]) -> PolicyExtraction:
        return self.service.extract_policy(chunks)
