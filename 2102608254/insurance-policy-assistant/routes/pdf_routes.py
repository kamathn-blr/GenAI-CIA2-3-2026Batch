from flask import Blueprint, jsonify, request
from werkzeug.exceptions import RequestEntityTooLarge
from werkzeug.utils import secure_filename

from services.pdf_service import MAX_PDF_BYTES, PDFError, extract_pdf

pdf_api = Blueprint("pdf_api", __name__)


@pdf_api.post("/api/pdf/extract")
def extract():
    # Allow multipart framing in addition to the per-file limit.
    if request.content_length and request.content_length > MAX_PDF_BYTES + 1024 * 1024:
        return jsonify(success=False, message="Upload exceeds the request limit."), 413
    try:
        files = request.files.getlist("file")
        if len(files) != 1 or not files[0].filename:
            raise PDFError("Send exactly one PDF in the file field.")
        upload = files[0]
        name = secure_filename(upload.filename) or "document.pdf"
        result = extract_pdf(upload.stream, name)
        return jsonify(success=True, message="Text extracted successfully.", data=result)
    except PDFError as exc:
        response = jsonify(success=False, message=str(exc))
        response.status_code = exc.status
        if exc.retry_after is not None:
            response.headers["Retry-After"] = str(exc.retry_after)
        return response
    except RequestEntityTooLarge:
        return jsonify(success=False, message="Upload exceeds the request limit."), 413
    except Exception:
        # Never include document content or parser internals in responses.
        return jsonify(success=False, message="The PDF could not be processed."), 422
