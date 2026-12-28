from collections.abc import Callable

from app.document_intelligence.chunker import chunk_pages
from app.document_intelligence.gemini_extractor import GeminiPolicyExtractor
from app.document_intelligence.models import DocumentChunk, DocumentExtractionResult, PolicyExtraction
from app.document_intelligence.preprocessor import preprocess_pdf

class DocumentIntelligenceEngine:
    def __init__(self, extractor: Callable[[list[DocumentChunk]], PolicyExtraction] | None = None):
        self.extractor = extractor or GeminiPolicyExtractor().extract

    def process(self, content: bytes, document_name: str = "policy.pdf") -> DocumentExtractionResult:
        pages, scanned_report = preprocess_pdf(content)
        chunks = chunk_pages(pages)
        if scanned_report.ocr_required:
            return DocumentExtractionResult(document_name=document_name, page_count=len(pages), status="ocr_required", scanned_pdf=scanned_report, pages=pages, chunks=chunks, extraction=None)
        extraction = self.extractor(chunks)
        return DocumentExtractionResult(document_name=document_name, page_count=len(pages), status="completed", scanned_pdf=scanned_report, pages=pages, chunks=chunks, extraction=extraction)
