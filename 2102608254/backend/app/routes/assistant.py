from flask import Blueprint, current_app, g, request

from app.auth import require_authenticated
from app.services.gemini_analysis_service import GeminiAnalysisError, _log_stage
from app.services.policy_assistant_service import PolicyAssistantError, SupabasePolicyAssistantService
from app.services.supabase_document_service import SupabaseDocumentError
from app.utils.responses import error_response, success_response


assistant_blueprint = Blueprint("assistant", __name__)


def _service() -> SupabasePolicyAssistantService:
    factory = current_app.extensions.get("policy_assistant_service_factory")
    if factory:
        return factory(g.user_id, g.access_token)
    return SupabasePolicyAssistantService(g.user_id, g.access_token)


@assistant_blueprint.post("/ask")
@require_authenticated
def ask_policy_question():
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or not isinstance(body.get("document_id"), str):
        return error_response("invalid_request", "Provide a policy document and question.", 400)
    _log_stage("assistant_request_received")
    try:
        result = _service().ask(body.get("document_id"), body.get("question"), body.get("history", []))
    except (PolicyAssistantError, GeminiAnalysisError, SupabaseDocumentError) as error:
        _log_stage("assistant_request_failed", error.code, getattr(error, "upstream_status", None) or error.status_code)
        return error_response(error.code, error.message, error.status_code)
    return success_response({"response": result})
