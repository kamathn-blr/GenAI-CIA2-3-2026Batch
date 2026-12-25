from io import BytesIO

from flask import Blueprint, current_app, g, request, send_file

from app.auth import require_authenticated
from app.services.policy_analysis_service import PolicyAnalysisError, SupabasePolicyAnalysisService
from app.services.policy_comparison_service import PolicyComparisonError, SupabasePolicyComparisonService
from app.services.report_pdf_service import (
    analysis_report_filename,
    build_comparison_pdf,
    build_policy_analysis_pdf,
    comparison_report_filename,
)
from app.services.supabase_document_service import SupabaseDocumentError
from app.utils.responses import error_response


reports_blueprint = Blueprint("reports", __name__)


def _analysis_service() -> SupabasePolicyAnalysisService:
    factory = current_app.extensions.get("policy_analysis_service_factory")
    if factory:
        return factory(g.user_id, g.access_token)
    return SupabasePolicyAnalysisService(g.user_id, g.access_token)


def _comparison_service() -> SupabasePolicyComparisonService:
    factory = current_app.extensions.get("policy_comparison_service_factory")
    if factory:
        return factory(g.user_id, g.access_token)
    return SupabasePolicyComparisonService(g.user_id, g.access_token)


def _pdf_response(content: bytes, filename: str):
    response = send_file(
        BytesIO(content),
        mimetype="application/pdf",
        as_attachment=True,
        download_name=filename,
        max_age=0,
    )
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@reports_blueprint.post("/policy-analysis")
@require_authenticated
def download_policy_analysis_report():
    body = request.get_json(silent=True)
    document_id = body.get("document_id") if isinstance(body, dict) else None
    if not isinstance(document_id, str):
        return error_response("invalid_request", "Select a policy document for the report.", 400)
    try:
        service = _analysis_service()
        record = service.get_latest_analysis(document_id)
        if record is None:
            return error_response("analysis_required", "Analyze this policy before downloading its report.", 409)
        document = service.documents.get_document(document_id)
        content = build_policy_analysis_pdf(document, record)
    except (PolicyAnalysisError, SupabaseDocumentError) as error:
        return error_response(error.code, error.message, error.status_code)
    except Exception as error:
        current_app.logger.error("pdf_report_generation_failed category=%s", type(error).__name__)
        return error_response("report_generation_failed", "The policy report could not be generated.", 500)
    return _pdf_response(content, analysis_report_filename(document.get("filename", "policy")))


@reports_blueprint.post("/comparison")
@require_authenticated
def download_comparison_report():
    body = request.get_json(silent=True)
    document_ids = body.get("document_ids") if isinstance(body, dict) else None
    try:
        comparison = _comparison_service().compare_documents(document_ids)
        content = build_comparison_pdf(comparison)
    except (PolicyComparisonError, PolicyAnalysisError, SupabaseDocumentError) as error:
        return error_response(error.code, error.message, error.status_code)
    except Exception as error:
        current_app.logger.error("pdf_report_generation_failed category=%s", type(error).__name__)
        return error_response("report_generation_failed", "The comparison report could not be generated.", 500)
    documents = comparison["documents"]
    return _pdf_response(
        content,
        comparison_report_filename(documents["left"]["filename"], documents["right"]["filename"]),
    )
