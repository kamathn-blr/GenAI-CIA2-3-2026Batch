from flask import Blueprint, jsonify, request
from werkzeug.exceptions import RequestEntityTooLarge
from werkzeug.utils import secure_filename

from services.gemini_service import GeminiError, analyze_policy, answer_policy_question
from services.pdf_service import MAX_PDF_BYTES, PDFError, extract_pdf
from routes.policy_record_routes import get_policy_record_owner_id, record_store
from services.policy_comparison_service import compare_analyses
from services.policy_record_store import RecordPayloadTooLarge

analysis_api = Blueprint("analysis_api", __name__)


@analysis_api.post("/api/ask")
def ask_policy():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify(success=False, message="Send a JSON object with a policy record ID and question."), 400
    record_id = payload.get("record_id")
    question = payload.get("question")
    if not isinstance(record_id, str) or not record_id or len(record_id) > 128:
        return jsonify(success=False, message="Select a valid analysed policy."), 400
    if not isinstance(question, str):
        return jsonify(success=False, message="Enter a question about the selected policy."), 400
    question = question.strip()
    if len(question) < 3 or len(question) > 500 or not any(char.isalpha() for char in question):
        return jsonify(success=False, message="Question must be 3 to 500 characters and include words."), 400
    record = record_store.get(record_id, get_policy_record_owner_id())
    if record is None:
        return jsonify(success=False, message="Policy not found or unavailable in this browser session."), 404
    pages = record.payload.get("pages")
    if not isinstance(pages, list) or not pages:
        return jsonify(success=False, message="This analysis does not include document text for questions. Analyse it again."), 422
    try:
        result = answer_policy_question(pages, question)
        return jsonify(success=True, message="Question answered.", data=result)
    except GeminiError as exc:
        return jsonify(success=False, message=str(exc)), exc.status


@analysis_api.post("/api/analyze")
def analyze():
    if request.content_length and request.content_length > MAX_PDF_BYTES + 1024 * 1024:
        return jsonify(success=False, message="Upload exceeds the request limit."), 413
    try:
        files = request.files.getlist("file")
        if len(files) != 1 or not files[0].filename:
            raise PDFError("Send exactly one PDF in the file field.")
        upload = files[0]
        document = extract_pdf(upload.stream, secure_filename(upload.filename) or "document.pdf")
        result = analyze_policy(document["pages"])
        record = record_store.create(get_policy_record_owner_id(), {
            "filename": document["filename"],
            "analysis": result,
            "pages": document["pages"],
        }, record_type="analysis")
        return jsonify(success=True, message="Policy analysis completed.",
                       data={"filename": document["filename"], "analysis": result,
                             "record_id": record.record_id})
    except (PDFError, GeminiError) as exc:
        response = jsonify(success=False, message=str(exc))
        response.status_code = exc.status
        retry_after = getattr(exc, "retry_after", None)
        if retry_after is not None:
            response.headers["Retry-After"] = str(retry_after)
        return response
    except RecordPayloadTooLarge:
        return jsonify(success=False, message="Analysis result exceeds the 2 MB temporary record limit."), 413
    except RequestEntityTooLarge:
        return jsonify(success=False, message="Upload exceeds the request limit."), 413
    except Exception:
        return jsonify(success=False, message="The policy could not be analysed."), 500


@analysis_api.post("/api/compare")
def compare_policies():
    # The Flask app also enforces a 20 MB request ceiling. This endpoint allows
    # two 10 MB PDFs plus multipart framing.
    if request.content_length and request.content_length > 2 * MAX_PDF_BYTES + 1024 * 1024:
        return jsonify(success=False, message="Combined uploads exceed the request limit."), 413
    try:
        files = request.files.getlist("file")
        if len(files) != 2 or any(not item.filename for item in files):
            raise PDFError("Send exactly two PDFs in the file field.")
        documents = []
        for upload in files:
            document = extract_pdf(upload.stream, secure_filename(upload.filename) or "policy.pdf")
            documents.append(document)
        analyses = [analyze_policy(document["pages"]) for document in documents]
        rows = compare_analyses(analyses[0], analyses[1])
        record = record_store.create(get_policy_record_owner_id(), {
            "policy_a": {"filename": documents[0]["filename"], "analysis": analyses[0]},
            "policy_b": {"filename": documents[1]["filename"], "analysis": analyses[1]},
            "comparison": rows,
        }, record_type="comparison")
        return jsonify(success=True, message="Policy comparison completed.",
                       data={"record_id": record.record_id,
                             "policy_a": record.payload["policy_a"],
                             "policy_b": record.payload["policy_b"],
                             "comparison": rows}), 200
    except (PDFError, GeminiError) as exc:
        response = jsonify(success=False, message=str(exc))
        response.status_code = exc.status
        retry_after = getattr(exc, "retry_after", None)
        if retry_after is not None:
            response.headers["Retry-After"] = str(retry_after)
        return response
    except RecordPayloadTooLarge:
        return jsonify(success=False, message="Comparison result exceeds the 2 MB temporary record limit."), 413
    except RequestEntityTooLarge:
        return jsonify(success=False, message="Combined uploads exceed the request limit."), 413
    except Exception:
        return jsonify(success=False, message="The policies could not be compared."), 500
