import re
import fitz

from app.core.errors import AppError
from app.document_intelligence.models import DocumentPage, ScannedPdfReport

SECTION_TERMS = re.compile(r"\b(benefits?|coverage|exclusions?|waiting period|premium|claims?|renewal|limitations?|definitions?|conditions?|deductible|co[- ]?payment|maternity)\b", re.I)
ALL_CAPS_HEADING = re.compile(r"^[A-Z][A-Z0-9 /&(),.'\-]{3,80}$")

def clean_text(value: str) -> str:
    value = value.replace("\u00a0", " ").replace("\r", "\n")
    lines = [re.sub(r"\s+", " ", line).strip() for line in value.split("\n")]
    lines = [line for line in lines if line]
    return "\n".join(lines)

def detect_section(text: str, previous: str | None = None) -> str | None:
    for line in text.splitlines()[:8]:
        if ALL_CAPS_HEADING.fullmatch(line) or (SECTION_TERMS.search(line) and len(line) <= 100):
            return line.strip(" :-")
    return previous

def preprocess_pdf(content: bytes) -> tuple[list[DocumentPage], ScannedPdfReport]:
    try:
        document = fitz.open(stream=content, filetype="pdf")
    except Exception as exc:
        raise AppError(422, "PDF_PARSE_FAILED", "The PDF could not be opened or is corrupted.") from exc
    if document.page_count == 0:
        document.close()
        raise AppError(422, "EMPTY_PDF", "The PDF has no pages.")
    pages: list[DocumentPage] = []
    scanned_pages: list[int] = []
    selectable_pages: list[int] = []
    current_section: str | None = None
    for index, page in enumerate(document):
        text = clean_text(page.get_text("text"))
        page_number = index + 1
        if len(re.sub(r"\s", "", text)) < 20:
            scanned_pages.append(page_number)
        else:
            selectable_pages.append(page_number)
        current_section = detect_section(text, current_section)
        pages.append(DocumentPage(page_number=page_number, text=text, section=current_section))
    document.close()
    scanned = len(scanned_pages) > 0 and (len(selectable_pages) == 0 or len(scanned_pages) / len(pages) >= 0.5)
    message = "OCR is required before extraction." if scanned else "Selectable text is available."
    return pages, ScannedPdfReport(is_scanned=scanned, ocr_required=scanned, scanned_pages=scanned_pages, selectable_text_pages=selectable_pages, message=message)
