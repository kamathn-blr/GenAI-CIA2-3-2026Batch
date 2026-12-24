"""Stateless server-to-server endpoints protected by APP_API_KEY."""
from flask import Blueprint, jsonify, request
from werkzeug.exceptions import RequestEntityTooLarge
from werkzeug.utils import secure_filename

from middleware.api_key_auth import require_app_api_key
from services.gemini_service import GeminiError, analyze_policy
from services.pdf_service import MAX_PDF_BYTES, PDFError, extract_pdf
from services.policy_comparison_service import compare_analyses

external_api = Blueprint("external_api", __name__, url_prefix="/external-api")
external_api.before_request(require_app_api_key)


@external_api.errorhandler(RequestEntityTooLarge)
def request_too_large(_error):
    return jsonify(success=False, message="Upload exceeds the request limit."), 413


@external_api.get("/health")
def health():
    return jsonify(success=True, message="External API is available.", data={"status": "ok"})


def _upload_files(expected_count, per_request_limit, prompt):
    if request.content_length and request.content_length > per_request_limit + 1024 * 1024:
        raise PDFError(prompt, status=413)
    files = request.files.getlist("file")
    if len(files) != expected_count or any(not item.filename for item in files):
        raise PDFError(prompt)
    documents = []
    for upload in files:
        documents.append(extract_pdf(
            upload.stream, secure_filename(upload.filename) or "policy.pdf"))
    return documents


def _json_error(error):
    response = jsonify(success=False, message=str(error))
    response.status_code = error.status
    retry_after = getattr(error, "retry_after", None)
    if retry_after is not None:
        response.headers["Retry-After"] = str(retry_after)
    return response


@external_api.post("/pdf/extract")
def extract():
    try:
        documents = _upload_files(1, MAX_PDF_BYTES, "Send exactly one PDF in the file field.")
        return jsonify(success=True, message="Text extracted successfully.", data=documents[0])
    except PDFError as exc:
        return _json_error(exc)
    except Exception:
        return jsonify(success=False, message="The PDF could not be processed."), 422


@external_api.post("/analyze")
def analyze():
    try:
        documents = _upload_files(1, MAX_PDF_BYTES, "Send exactly one PDF in the file field.")
        document = documents[0]
        analysis = analyze_policy(document["pages"])
        return jsonify(success=True, message="Policy analysis completed.",
                       data={"filename": document["filename"], "analysis": analysis})
    except (PDFError, GeminiError) as exc:
        return _json_error(exc)
    except Exception:
        return jsonify(success=False, message="The policy could not be analysed."), 500


@external_api.post("/compare")
def compare():
    try:
        documents = _upload_files(
            2, 2 * MAX_PDF_BYTES, "Send exactly two PDFs in the file field.")
        analyses = [analyze_policy(document["pages"]) for document in documents]
        rows = compare_analyses(analyses[0], analyses[1])
        return jsonify(success=True, message="Policy comparison completed.", data={
            "policy_a": {"filename": documents[0]["filename"], "analysis": analyses[0]},
            "policy_b": {"filename": documents[1]["filename"], "analysis": analyses[1]},
            "comparison": rows,
        })
    except (PDFError, GeminiError) as exc:
        return _json_error(exc)
    except Exception:
        return jsonify(success=False, message="The policies could not be compared."), 500

@external_api.post("/ask")
def ask():
    from services.gemini_service import answer_policy_question
    try:
        question = request.form.get("question", "").strip()
        if not 3 <= len(question) <= 500 or not any(c.isalpha() for c in question):
            raise PDFError("Question must contain words and be 3 to 500 characters.")
        document = _upload_files(1, MAX_PDF_BYTES, "Send exactly one PDF in the file field.")[0]
        answer = answer_policy_question(document["pages"], question)
        return jsonify(success=True, message="Question answered.", data=answer)
    except (PDFError, GeminiError) as exc:
        return _json_error(exc)
    except RequestEntityTooLarge:
        return jsonify(success=False, message="Upload exceeds the request limit."), 413
    except Exception:
        return jsonify(success=False, message="The question could not be answered."), 500


@external_api.post("/explain")
def explain():
    from services.gemini_service import explain_term
    payload = request.get_json(silent=True)
    term = payload.get("term") if isinstance(payload, dict) else None
    if not isinstance(term, str) or not 2 <= len(term.strip()) <= 100:
        return jsonify(success=False, message="Provide a term of 2 to 100 characters."), 400
    try:
        return jsonify(success=True, message="Term explained.", data=explain_term(term.strip()))
    except GeminiError as exc:
        return _json_error(exc)


@external_api.post("/report")
def report():
    from io import BytesIO
    from types import SimpleNamespace
    from flask import send_file
    from services.report_service import (
        ReportRecordError, build_single_policy_report, build_comparison_report)
    try:
        count = len(request.files.getlist("file"))
        if count not in (1, 2):
            raise PDFError("Send one or two PDFs in the file field.")
        documents = _upload_files(count, count * MAX_PDF_BYTES, "Invalid PDF upload.")
        policies = [{"filename": d["filename"], "analysis": analyze_policy(d["pages"])}
                    for d in documents]
        if count == 1:
            record = SimpleNamespace(record_type="analysis", payload={
                **policies[0], "pages": documents[0]["pages"]})
            content, filename = build_single_policy_report(record)
        else:
            a, b = policies
            record = SimpleNamespace(record_type="comparison", payload={
                "policy_a": a, "policy_b": b,
                "comparison": compare_analyses(a["analysis"], b["analysis"])})
            content, filename = build_comparison_report(record)
        response = send_file(BytesIO(content), mimetype="application/pdf",
                             as_attachment=True, download_name=filename)
        response.headers["Cache-Control"] = "private, no-store"
        return response
    except (PDFError, GeminiError) as exc:
        return _json_error(exc)
    except RequestEntityTooLarge:
        return jsonify(success=False, message="Upload exceeds the request limit."), 413
    except ReportRecordError:
        return jsonify(success=False, message="Report data could not be validated."), 422
    except Exception:
        return jsonify(success=False, message="The report could not be generated."), 500
