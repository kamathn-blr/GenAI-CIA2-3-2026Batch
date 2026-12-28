import fitz

from app.document_intelligence.chunker import chunk_pages
from app.document_intelligence.engine import DocumentIntelligenceEngine
from app.document_intelligence.models import DocumentPage, EvidenceField, ExtractionStatus, PolicyExtraction
from app.document_intelligence.preprocessor import clean_text, preprocess_pdf

def make_pdf(*texts: str) -> bytes:
    document = fitz.open()
    for text in texts:
        page = document.new_page()
        if text:
            page.insert_text((72, 72), text)
    content = document.tobytes()
    document.close()
    return content

def complete_extraction(_: list) -> PolicyExtraction:
    missing = EvidenceField(confidence=0, status=ExtractionStatus.NOT_FOUND)
    return PolicyExtraction(**{name: missing for name in PolicyExtraction.model_fields})

def test_clean_text_removes_unnecessary_whitespace():
    assert clean_text("  PREMIUM:\u00a0\n\n  $100  per month  ") == "PREMIUM:\n$100 per month"

def test_preprocess_preserves_page_numbers_and_detects_selectable_text():
    pages, report = preprocess_pdf(make_pdf("POLICY BENEFITS\nHospitalization is covered.", "EXCLUSIONS\nDental treatment is excluded."))
    assert [page.page_number for page in pages] == [1, 2]
    assert pages[0].section == "POLICY BENEFITS"
    assert report.ocr_required is False
    assert report.selectable_text_pages == [1, 2]

def test_preprocess_reports_scanned_pdf_when_pages_have_no_text():
    _, report = preprocess_pdf(make_pdf("", ""))
    assert report.is_scanned is True
    assert report.ocr_required is True
    assert report.scanned_pages == [1, 2]

def test_chunker_returns_page_aware_chunks():
    pages = [DocumentPage(page_number=3, section="COVERAGE", text="Hospitalization is covered. " * 100)]
    chunks = chunk_pages(pages, max_chars=100, overlap_chars=20)
    assert len(chunks) > 1
    assert all(chunk.page_numbers == [3] for chunk in chunks)
    assert chunks[0].section == "COVERAGE"

def test_engine_does_not_call_extractor_for_scanned_document():
    called = False
    def extractor(_):
        nonlocal called
        called = True
        return complete_extraction([])
    result = DocumentIntelligenceEngine(extractor=extractor).process(make_pdf(""), "scan.pdf")
    assert result.status == "ocr_required"
    assert result.extraction is None
    assert called is False

def test_policy_extraction_validates_every_field_and_missing_is_explicit():
    result = complete_extraction([])
    assert len(PolicyExtraction.model_fields) == 16
    assert all(value.status == ExtractionStatus.NOT_FOUND for value in result.__dict__.values())
