"""Short-lived PDF parser worker. Input and output are streamed through pipes."""
from io import BytesIO
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pypdf import PdfReader
from pypdf.errors import PdfReadError

MAX_PDF_BYTES = 10 * 1024 * 1024
MAX_PAGES = 300
MAX_TEXT_CHARS = 2_000_000


class WorkerPDFError(Exception):
    def __init__(self, message, status=422):
        super().__init__(message)
        self.status = status


def parse_document(raw, filename):
    import re

    if not raw or not raw.startswith(b"%PDF-"):
        raise WorkerPDFError("The file is empty or does not have a valid PDF header.", 400)
    try:
        reader = PdfReader(BytesIO(raw), strict=False)
        if reader.is_encrypted:
            raise WorkerPDFError("This PDF is password-protected. Upload an unlocked copy.")
        count = len(reader.pages)
        if not count:
            raise WorkerPDFError("This PDF has no pages.")
        if count > MAX_PAGES:
            raise WorkerPDFError("PDF exceeds the 300-page processing limit.")
        pages = []
        image_only = []
        total = 0
        for number, page in enumerate(reader.pages, start=1):
            text = page.extract_text() or ""
            text = re.sub(r"[^\S\n]+", " ", text)
            text = re.sub(r"\n{3,}", "\n\n", text).strip()
            if not text and len(page.images):
                image_only.append(number)
            total += len(text)
            if total > MAX_TEXT_CHARS:
                raise WorkerPDFError("Extracted text exceeds the processing limit.")
            pages.append({"page": number, "text": text})
        if image_only:
            raise WorkerPDFError(
                "Pages " + ", ".join(map(str, image_only)) +
                " may be scanned images. Run OCR and upload a searchable PDF.")
        if not total:
            raise WorkerPDFError(
                "No extractable text was found. Upload a searchable PDF; scanned files may need OCR.")
        return {"filename": filename, "size_bytes": len(raw), "page_count": count,
                "character_count": total, "pages": pages}
    except WorkerPDFError:
        raise
    except Exception as exc:
        # Parser exceptions can contain document-derived fragments or internals.
        if isinstance(exc, (PdfReadError, ValueError, TypeError, KeyError,
                            OSError, RecursionError, IndexError, OverflowError)):
            raise WorkerPDFError("The PDF is corrupted or could not be read.") from None
        raise WorkerPDFError("The PDF is corrupted or could not be read.") from None


def main():
    try:
        metadata_line = sys.stdin.buffer.readline(8192)
        metadata = json.loads(metadata_line.decode("utf-8"))
        filename = metadata.get("filename") if isinstance(metadata, dict) else None
        if not isinstance(filename, str) or len(filename) > 255:
            raise WorkerPDFError("The PDF filename is invalid.", 400)
        raw = sys.stdin.buffer.read(MAX_PDF_BYTES + 1)
        if len(raw) > MAX_PDF_BYTES:
            raise WorkerPDFError("PDF exceeds the 10 MB limit.", 413)
        document = parse_document(raw, filename)
        response = {"ok": True, "document": document}
    except WorkerPDFError as exc:
        response = {"ok": False, "status": exc.status, "message": str(exc)}
    except Exception:
        response = {"ok": False, "status": 422,
                    "message": "The PDF is corrupted or could not be read."}
    sys.stdout.buffer.write(json.dumps(
        response, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))


if __name__ == "__main__":
    main()
