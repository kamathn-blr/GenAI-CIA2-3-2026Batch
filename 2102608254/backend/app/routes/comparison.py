from flask import Blueprint, current_app, g, request

from app.auth import require_authenticated
from app.services.policy_analysis_service import PolicyAnalysisError
from app.services.policy_comparison_service import PolicyComparisonError, SupabasePolicyComparisonService
from app.services.supabase_document_service import SupabaseDocumentError
from app.utils.responses import error_response, success_response


comparison_blueprint = Blueprint("comparison", __name__)


def _service() -> SupabasePolicyComparisonService:
    factory = current_app.extensions.get("policy_comparison_service_factory")
    if factory:
        return factory(g.user_id, g.access_token)
    return SupabasePolicyComparisonService(g.user_id, g.access_token)


@comparison_blueprint.post("")
@require_authenticated
def compare_policies():
    body = request.get_json(silent=True)
    document_ids = body.get("document_ids") if isinstance(body, dict) else None
    try:
        comparison = _service().compare_documents(document_ids)
    except (PolicyComparisonError, PolicyAnalysisError, SupabaseDocumentError) as error:
        return error_response(error.code, error.message, error.status_code)
    return success_response({"comparison": comparison})
