from __future__ import annotations

import hmac
import tempfile
from functools import wraps
from pathlib import Path
from typing import Any, Callable, TypeVar

from flask import Blueprint, current_app, g, request

from app.services.document_service import DocumentError, DocumentService
from app.services.gemini_analysis_service import GeminiAnalysisError, GeminiPolicyAnalyzer, validate_analysis
from app.services.policy_analysis_service import SupabasePolicyAnalysisService
from app.services.policy_comparison_service import SupabasePolicyComparisonService
from app.utils.responses import error_response, success_response

external_api_blueprint = Blueprint("external_api", __name__)
F = TypeVar("F", bound=Callable)
MAX_ANALYSIS_TEXT_CHARACTERS = 400_000
MIN_EXTERNAL_API_KEY_LENGTH = 32


def require_api_key(view: F) -> F:
    @wraps(view)
    def wrapped(*args, **kwargs):
        configured_key = current_app.config.get("EXTERNAL_API_KEY", "")
        if not isinstance(configured_key, str) or len(configured_key) < MIN_EXTERNAL_API_KEY_LENGTH:
            current_app.logger.error("external_api_auth_unavailable category=key_missing_or_too_short")
            return error_response("external_api_not_configured", "External API authentication is not configured.", 503)

        supplied_key = request.headers.get("X-API-Key", "")
        if not supplied_key or not hmac.compare_digest(
            supplied_key.encode("utf-8"), configured_key.encode("utf-8")
        ):
            current_app.logger.warning("external_api_auth_failed category=missing_or_invalid_key")
            return error_response("authentication_failed", "A valid API key is required.", 401)

        g.external_api_authenticated = True
        return view(*args, **kwargs)

    return wrapped  # type: ignore[return-value]


@external_api_blueprint.get("/health")
@require_api_key
def external_health():
    return success_response({"status": "ok", "authenticated": g.external_api_authenticated})


@external_api_blueprint.post("/pdf/extract")
@require_api_key
def extract_pdf():
    upload = request.files.get("file")
    if upload is None:
        return error_response("missing_file", "Upload a PDF using the 'file' field.", 400)
    filename = upload.filename or ""
    if not filename:
        return error_response("missing_filename", "Choose a PDF file to upload.", 400)
    if not filename.lower().endswith(".pdf"):
        return error_response("invalid_file_extension", "Only files with a .pdf extension are accepted.", 415)
    if upload.mimetype.lower() != "application/pdf":
        return error_response("invalid_mime_type", "The uploaded file must use the application/pdf MIME type.", 415)

    service = DocumentService()
    try:
        with tempfile.TemporaryDirectory(prefix="policy-atlas-extract-") as temporary_directory:
            pdf_path = Path(temporary_directory) / "input.pdf"
            size_bytes = service._copy_and_validate(upload, pdf_path)
            extraction = service._extract_text(pdf_path)
    except DocumentError as error:
        return error_response(error.code, error.message, error.status_code)

    return success_response({
        "filename": service._safe_display_filename(filename),
        "size_bytes": size_bytes,
        "page_count": extraction["page_count"],
        "pages_with_text": extraction["pages_with_text"],
        "extraction_status": extraction["status"],
        "extraction_message": extraction["message"],
        "pages": extraction["pages"],
    })


@external_api_blueprint.post("/analyze")
@require_api_key
def analyze_policy():
    body = request.get_json(silent=True)
    pages = body.get("pages") if isinstance(body, dict) else None
    if not isinstance(pages, list) or not pages:
        return error_response("invalid_request", "Provide extracted policy pages in the 'pages' array.", 400)

    normalized_pages: list[tuple[int, str]] = []
    seen_pages: set[int] = set()
    for page in pages:
        if not isinstance(page, dict):
            return error_response("invalid_request", "Each page must include a positive page_number and text.", 400)
        page_number = page.get("page_number")
        text = page.get("text")
        if type(page_number) is not int or page_number < 1 or not isinstance(text, str):
            return error_response("invalid_request", "Each page must include a positive page_number and text.", 400)
        if page_number in seen_pages:
            return error_response("invalid_request", "Page numbers must be unique.", 400)
        seen_pages.add(page_number)
        normalized_pages.append((page_number, text.strip()))

    policy_text = "\n\n".join(f"[Page {number}]\n{text}" for number, text in normalized_pages if text)
    if not policy_text:
        return error_response("no_extracted_text", "No extracted policy text is available to analyze.", 422)
    if len(policy_text) > MAX_ANALYSIS_TEXT_CHARACTERS:
        return error_response("policy_text_too_large", "The extracted policy text exceeds the analysis limit.", 413)

    analyzer = GeminiPolicyAnalyzer(
        current_app.config.get("GEMINI_API_KEY", ""),
        current_app.config.get("GEMINI_MODEL", "gemini-3.5-flash-lite"),
        timeout_seconds=int(current_app.config.get("GEMINI_TIMEOUT_SECONDS", 45)),
    )
    try:
        analysis = analyzer.analyze(policy_text)
    except GeminiAnalysisError as error:
        return error_response(error.code, error.message, error.status_code)

    available_pages = {number for number, text in normalized_pages if text}
    if not SupabasePolicyAnalysisService._source_pages_are_valid(analysis, available_pages):
        return error_response(
            "invalid_source_page_reference",
            "The analysis returned source pages that do not match the supplied pages.",
            502,
        )
    return success_response({"analysis": analysis})


@external_api_blueprint.post("/compare")
@require_api_key
def compare_policies():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return error_response("invalid_request", "Provide policy_a and policy_b analysis objects.", 400)

    policy_a = body.get("policy_a")
    policy_b = body.get("policy_b")
    if not isinstance(policy_a, dict) or not isinstance(policy_b, dict):
        return error_response("invalid_request", "Provide policy_a and policy_b analysis objects.", 400)

    try:
        analysis_a = validate_analysis(policy_a.get("analysis"))
        analysis_b = validate_analysis(policy_b.get("analysis"))
    except GeminiAnalysisError:
        return error_response("invalid_analysis", "Both policies must contain a complete saved analysis object.", 400)

    name_a = policy_a.get("name", "Policy A")
    name_b = policy_b.get("name", "Policy B")
    if not isinstance(name_a, str) or not name_a.strip() or len(name_a) > 255:
        return error_response("invalid_request", "policy_a.name must be a non-empty name of at most 255 characters.", 400)
    if not isinstance(name_b, str) or not name_b.strip() or len(name_b) > 255:
        return error_response("invalid_request", "policy_b.name must be a non-empty name of at most 255 characters.", 400)

    comparison = {
        "documents": {
            "left": {"filename": name_a.strip()},
            "right": {"filename": name_b.strip()},
        },
        "sections": SupabasePolicyComparisonService._compare_analyses(analysis_a, analysis_b),
    }
    return success_response({"comparison": comparison})
