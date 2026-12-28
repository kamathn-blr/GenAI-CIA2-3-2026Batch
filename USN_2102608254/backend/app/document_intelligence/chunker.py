import re
from app.document_intelligence.models import DocumentChunk, DocumentPage

def chunk_pages(pages: list[DocumentPage], max_chars: int = 1800, overlap_chars: int = 240) -> list[DocumentChunk]:
    chunks: list[DocumentChunk] = []
    sequence = 1
    for page in pages:
        if not page.text:
            continue
        sentences = re.split(r"(?<=[.!?])\s+", page.text)
        current = ""
        for sentence in sentences:
            candidate = f"{current} {sentence}".strip()
            if current and len(candidate) > max_chars:
                chunks.append(DocumentChunk(chunk_id=f"chunk-{sequence}", page_numbers=[page.page_number], section=page.section, text=current))
                sequence += 1
                current = f"{current[-overlap_chars:]} {sentence}".strip()
            else:
                current = candidate
        if current:
            chunks.append(DocumentChunk(chunk_id=f"chunk-{sequence}", page_numbers=[page.page_number], section=page.section, text=current))
            sequence += 1
    return chunks
