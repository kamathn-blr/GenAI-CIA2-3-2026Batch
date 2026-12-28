import fitz
from app.core.errors import AppError

def extract_pdf_text(content: bytes) -> dict:
    try:
        document = fitz.open(stream=content, filetype="pdf")
    except Exception as exc:
        raise AppError(422, "PDF_PARSE_FAILED", "The PDF could not be opened or is corrupted.") from exc
    pages = []
    for index, page in enumerate(document):
        text = page.get_text("text").strip()
        pages.append({"page_number": index + 1, "text": text})
    document.close()
    full_text = "\n\n".join(page["text"] for page in pages if page["text"])
    if not full_text.strip():
        raise AppError(422, "NO_TEXT_FOUND", "No selectable text was found. OCR support is not enabled yet.")
    return {"page_count": len(pages), "text": full_text, "pages": pages}
