import io
import json
import urllib.error
from urllib.parse import parse_qs, urlparse

import pytest

from app import create_app
from app.services.gemini_analysis_service import GeminiAnalysisError, GeminiPolicyAnalyzer
from app.services.policy_assistant_service import PolicyAssistantError, SupabasePolicyAssistantService
from app.services.supabase_document_service import SupabaseDocumentError

USER_A = "11111111-1111-4111-8111-111111111111"
USER_B = "22222222-2222-4222-8222-222222222222"
DOC_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
FOREIGN_DOC_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"


class FakeClient:
    def __init__(self, analysis_rows=None):
        self.analysis_rows = analysis_rows or []
        self.calls = []

    def request(self, method, path, **_kwargs):
        self.calls.append((method, path))
        if "/policy_analyses?" in path:
            return self.analysis_rows
        return []


class FakeDocuments:
    user_id = USER_A

    def __init__(self, pages=None, analysis_rows=None):
        self.pages = pages if pages is not None else [{"page_number": 3, "extracted_text": "The maternity waiting period is 24 months."}]
        self.client = FakeClient(analysis_rows or [{"analysis_json": {"policy_name": "Plan A", "waiting_periods": []}}])

    def get_extracted_pages(self, document_id):
        if document_id != DOC_ID:
            raise SupabaseDocumentError("document_not_found", "Document not found.", 404)
        return ({"id": DOC_ID, "filename": "Policy A.pdf", "extraction_status": "extracted"}, self.pages)

    def get_document(self, document_id):
        if document_id != DOC_ID:
            raise SupabaseDocumentError("document_not_found", "Document not found.", 404)
        return {"id": DOC_ID, "filename": "Policy A.pdf"}


class FakeAnalyzer:
    def __init__(self):
        self.received = None

    def answer_question(self, question, page_context, saved_analysis, available_pages, history_text):
        self.received = (question, page_context, saved_analysis, available_pages, history_text)
        return {"answer": "The waiting period is 24 months.", "source_pages": [3]}


def test_assistant_uses_user_scoped_page_text_saved_analysis_and_history():
    docs = FakeDocuments()
    analyzer = FakeAnalyzer()
    app = create_app({"TESTING": True, "GEMINI_MODEL": "gemini-test"})
    with app.app_context():
        service = SupabasePolicyAssistantService(USER_A, "user-token", document_service=docs, analyzer=analyzer)
        answer = service.ask(DOC_ID, "What is the maternity waiting period?", [{"role": "user", "content": "I have a question."}])

    assert answer["document"]["filename"] == "Policy A.pdf"
    assert answer["answer"] == "The waiting period is 24 months."
    assert answer["source_pages"] == [3]
    question, context, saved, pages, history = analyzer.received
    assert question == "What is the maternity waiting period?"
    assert "[Page 3]" in context and "maternity waiting period is 24 months" in context
    assert saved["policy_name"] == "Plan A"
    assert pages == {3}
    assert "I have a question." in history
    assert docs.client.calls[0][1].startswith("/rest/v1/policy_analyses?")
    assert f"owner_id=eq.{USER_A}" in docs.client.calls[0][1]


def test_assistant_rejects_another_users_document_before_reading_pages():
    docs = FakeDocuments()
    analyzer = FakeAnalyzer()
    app = create_app({"TESTING": True, "GEMINI_MODEL": "gemini-test"})
    with app.app_context():
        service = SupabasePolicyAssistantService(USER_A, "user-token", document_service=docs, analyzer=analyzer)
        with pytest.raises(SupabaseDocumentError) as error:
            service.ask(FOREIGN_DOC_ID, "What is covered?")
    assert error.value.code == "document_not_found"
    assert analyzer.received is None


def test_assistant_reports_missing_extracted_text_without_calling_gemini():
    docs = FakeDocuments(pages=[])
    analyzer = FakeAnalyzer()
    app = create_app({"TESTING": True, "GEMINI_MODEL": "gemini-test"})
    with app.app_context():
        service = SupabasePolicyAssistantService(USER_A, "user-token", document_service=docs, analyzer=analyzer)
        with pytest.raises(PolicyAssistantError) as error:
            service.ask(DOC_ID, "What is the coverage?")
    assert error.value.code == "policy_text_unavailable"
    assert analyzer.received is None


def test_assistant_validates_question_and_bounded_history():
    docs = FakeDocuments()
    app = create_app({"TESTING": True, "GEMINI_MODEL": "gemini-test"})
    with app.app_context():
        service = SupabasePolicyAssistantService(USER_A, "user-token", document_service=docs, analyzer=FakeAnalyzer())
        with pytest.raises(PolicyAssistantError) as empty:
            service.ask(DOC_ID, "  ")
        with pytest.raises(PolicyAssistantError) as long_history:
            service.ask(DOC_ID, "Question", [{"role": "user", "content": "x"}] * 9)
    assert empty.value.code == "question_required"
    assert long_history.value.code == "invalid_chat_history"


def test_long_document_selection_stays_bounded_and_selects_matching_pages():
    pages = [(page, f"General policy wording {page}. " + ("common text " * 190)) for page in range(1, 70)]
    pages[-2] = (68, "Maternity waiting period and prenatal benefit details. " + ("specific text " * 190))
    context, selected = SupabasePolicyAssistantService._select_pages(pages, "What is the maternity waiting period?")
    assert len(context) <= SupabasePolicyAssistantService.max_context_characters + 100
    assert len(selected) <= SupabasePolicyAssistantService.max_context_pages
    assert 68 in selected
    assert "[Page 68]" in context


def test_gemini_assistant_parses_structured_interactions_answer_and_citations(monkeypatch):
    generated = {"answer": "The waiting period is 24 months.", "source_pages": [3]}
    received = {}

    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self):
            return json.dumps({"steps": [{"type": "model_output", "content": [{"type": "text", "text": json.dumps(generated)}]}]}).encode()

    def respond(request, timeout):
        received["body"] = json.loads(request.data)
        return Response()

    monkeypatch.setattr("app.services.gemini_analysis_service.urllib.request.urlopen", respond)
    answer = GeminiPolicyAnalyzer("fake-test-key", "gemini-test").answer_question(
        "Question", "[Page 3]\nSource text", {"policy_name": "Plan A"}, {3}
    )
    assert answer == generated
    assert received["body"]["store"] is False
    assert "The information could not be found in the provided document." in received["body"]["input"]
    assert "Do not infer" in received["body"]["input"]


def test_gemini_assistant_rejects_invalid_source_page_citation(monkeypatch):
    generated = {"answer": "A stated detail.", "source_pages": [99]}

    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self):
            return json.dumps({"steps": [{"type": "model_output", "content": [{"type": "text", "text": json.dumps(generated)}]}]}).encode()

    monkeypatch.setattr("app.services.gemini_analysis_service.urllib.request.urlopen", lambda *_args, **_kwargs: Response())
    with pytest.raises(GeminiAnalysisError) as error:
        GeminiPolicyAnalyzer("fake-test-key", "gemini-test").answer_question("Question", "Text", None, {3})
    assert error.value.code == "assistant_invalid_source_pages"


def test_assistant_endpoint_requires_authentication():
    app = create_app({"TESTING": True})
    response = app.test_client().post("/api/assistant/ask", json={"document_id": DOC_ID, "question": "What is covered?"})
    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "authentication_required"


def test_assistant_endpoint_uses_verified_identity_and_returns_answer():
    app = create_app({"TESTING": True})
    app.extensions["supabase_jwt_verifier"] = type("Verifier", (), {"verify": lambda self, token: USER_A})()

    class FakeService:
        def ask(self, document_id, question, history):
            assert document_id == DOC_ID
            assert question == "What is covered?"
            assert history == []
            return {"answer": "The provided text does not specify this.", "source_pages": []}

    app.extensions["policy_assistant_service_factory"] = lambda user_id, _token: FakeService() if user_id == USER_A else None
    response = app.test_client().post(
        "/api/assistant/ask",
        json={"document_id": DOC_ID, "question": "What is covered?"},
        headers={"Authorization": "Bearer verified-token"},
    )
    assert response.status_code == 200
    assert response.get_json()["data"]["response"]["answer"] == "The provided text does not specify this."
