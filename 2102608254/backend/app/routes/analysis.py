from flask import Blueprint, current_app, g

from app.auth import require_authenticated
from app.services.gemini_analysis_service import GeminiAnalysisError, _log_stage
from app.services.policy_analysis_service import PolicyAnalysisError, SupabasePolicyAnalysisService
from app.services.supabase_document_service import SupabaseDocumentError
from app.utils.responses import error_response, success_response


analysis_blueprint = Blueprint("analysis", __name__)


def _service() -> SupabasePolicyAnalysisService:
    factory = current_app.extensions.get("policy_analysis_service_factory")
    if factory:
        return factory(g.user_id, g.access_token)
    return SupabasePolicyAnalysisService(g.user_id, g.access_token)


def _handle_analysis_error(error: PolicyAnalysisError | GeminiAnalysisError | SupabaseDocumentError):
    if isinstance(error, GeminiAnalysisError):
        upstream_status = error.upstream_status
    elif isinstance(error, SupabaseDocumentError):
        upstream_status = error.upstream_status
    else:
        upstream_status = None
    current_app.logger.warning(
        "policy_analysis_stage stage=analysis_failed category=%s http_status=%s",
        error.code,
        upstream_status if upstream_status is not None else error.status_code,
    )
    return error_response(error.code, error.message, error.status_code)


@analysis_blueprint.post("/<document_id>/analysis")
@require_authenticated
def analyze_document(document_id: str):
    _log_stage("analysis_request_received")
    try:
        analysis = _service().analyze_document(document_id)
    except (PolicyAnalysisError, GeminiAnalysisError, SupabaseDocumentError) as error:
        return _handle_analysis_error(error)
    _log_stage("analysis_completed", http_status=201)
    return success_response({"analysis": analysis}, 201)


@analysis_blueprint.get("/<document_id>/analysis")
@require_authenticated
def get_latest_analysis(document_id: str):
    current_app.logger.info(
        "analysis_route_reached method=GET document_id=%s authenticated=true",
        document_id,
    )
    try:
        analysis = _service().get_latest_analysis(document_id)
    except (PolicyAnalysisError, GeminiAnalysisError, SupabaseDocumentError) as error:
        return _handle_analysis_error(error)
    current_app.logger.info(
        "analysis_route_completed document_id=%s saved_analysis=%s",
        document_id,
        analysis is not None,
    )
    return success_response({"analysis": analysis})
