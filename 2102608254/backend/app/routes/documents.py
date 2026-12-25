from flask import Blueprint, current_app, g, request

from app.auth import require_authenticated
from app.services.document_service import DocumentError, DocumentService
from app.services.supabase_document_service import SupabaseDocumentError, SupabaseDocumentService
from app.utils.responses import error_response, success_response

documents_blueprint = Blueprint("documents", __name__)


def _service():
    if current_app.testing and current_app.config.get("LOCAL_DOCUMENT_TEST_MODE"):
        return DocumentService()
    return SupabaseDocumentService(g.user_id, g.access_token)


def _handle_document_error(error):
    return error_response(error.code, error.message, error.status_code)


@documents_blueprint.post("")
@require_authenticated
def upload_document():
    if "file" not in request.files:
        return error_response("missing_file", "Upload a PDF using the 'file' field.", 400)
    try:
        document = _service().create_document(request.files["file"])
    except (SupabaseDocumentError, DocumentError) as error:
        return _handle_document_error(error)
    current_app.logger.info("Stored authenticated document id %s", document["id"])
    return success_response({"document": document}, 201)


@documents_blueprint.get("")
@require_authenticated
def list_documents():
    try:
        documents = _service().list_documents()
    except (SupabaseDocumentError, DocumentError) as error:
        return _handle_document_error(error)
    return success_response({"documents": documents, "count": len(documents)})


@documents_blueprint.get("/history")
@require_authenticated
def list_history():
    try:
        service = _service()
        if hasattr(service, "list_history"):
            history = service.list_history()
        else:
            history = [
                {**document, "analysis": None, "analysis_status": "not_analyzed"}
                for document in service.list_documents()
            ]
    except (SupabaseDocumentError, DocumentError) as error:
        return _handle_document_error(error)
    return success_response({"history": history, "count": len(history)})


@documents_blueprint.get("/<document_id>")
@require_authenticated
def get_document(document_id: str):
    try:
        document = _service().get_document(document_id)
    except (SupabaseDocumentError, DocumentError) as error:
        return _handle_document_error(error)
    return success_response({"document": document})


@documents_blueprint.delete("/<document_id>")
@require_authenticated
def delete_document(document_id: str):
    try:
        _service().delete_document(document_id)
    except (SupabaseDocumentError, DocumentError) as error:
        return _handle_document_error(error)
    current_app.logger.info("Deleted authenticated document id %s", document_id)
    return success_response({"id": document_id, "deleted": True})
