import io
import json
import urllib.error
from urllib.parse import parse_qs, urlparse

import pytest
from flask import Flask

from app import create_app
from app.auth import AuthenticationError
from app.services.gemini_analysis_service import GeminiAnalysisError, GeminiPolicyAnalyzer
from app.services.policy_analysis_service import PolicyAnalysisError, SupabasePolicyAnalysisService
from app.services.supabase_document_service import SupabaseDocumentError, SupabaseDocumentService

USER_A = "11111111-1111-4111-8111-111111111111"
USER_B = "22222222-2222-4222-8222-222222222222"
DOCUMENT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"


def complete_analysis(source_page=2):
    return {
        "policy_name": "Sample Health Plan",
        "policy_type": "Health insurance",
        "sum_insured": "₹5 lakh",
        "coverage_benefits": [{"name": "Hospitalisation", "details": "Covered subject to terms.", "source_pages": [source_page]}],
        "waiting_periods": [{"type": "Pre-existing disease", "duration": "36 months", "details": "Applies as stated.", "source_pages": [source_page]}],
        "exclusions": [{"item": "Cosmetic treatment", "details": "Excluded unless medically necessary.", "source_pages": [source_page]}],
        "limitations_and_sub_limits": [{"item": "Room rent", "limit": "1% of sum insured per day", "details": "Daily room limit.", "source_pages": [source_page]}],
        "important_conditions": [{"condition": "Claim notice", "details": "Notify within the stated period.", "source_pages": [source_page]}],
        "pre_hospitalisation_coverage": {"status": "specified", "duration": "30 days", "details": "Covered before admission.", "source_pages": [source_page]},
        "post_hospitalisation_coverage": {"status": "not_specified", "duration": "", "details": "", "source_pages": []},
    }


class FakeClient:
    def __init__(self, response=None):
        self.calls = []
        self.response = response

    def request(self, method, path, body=None, prefer=None, **kwargs):
        self.calls.append((method, path, body, prefer))
        if method == "POST":
            if self.response is not None:
                return self.response
            return [{"id": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "document_id": DOCUMENT_ID,
                     "model_name": "gemini-test", "analysis_json": body["analysis_json"],
                     "created_at": "2026-12-25T10:00:00Z"}]
        return []


class FakeDocuments:
    user_id = USER_A

    def __init__(self, status="extracted", pages=None, client=None):
        self.client = client or FakeClient()
        self.status = status
        self.pages = pages if pages is not None else [{"page_number": 2, "extracted_text": "Coverage text"}]

    def get_extracted_pages(self, document_id):
        return ({"id": DOCUMENT_ID, "extraction_status": self.status}, self.pages)

    def get_document(self, document_id):
        return {"id": DOCUMENT_ID}


class FakeAnalyzer:
    def __init__(self, result=None, error=None):
        self.result = result or complete_analysis()
        self.error = error
        self.seen_text = None

    def analyze(self, page_text):
        self.seen_text = page_text
        if self.error:
            raise self.error
        return self.result


def test_analysis_route_requires_verified_bearer_token():
    app = create_app({"TESTING": True})
    client = app.test_client()
    response = client.post(f"/api/documents/{DOCUMENT_ID}/analysis")
    lookup_response = client.get(f"/api/documents/{DOCUMENT_ID}/analysis")
    documents_response = client.get("/api/documents")
    assert response.status_code == 401
    assert lookup_response.status_code == 401
    assert documents_response.status_code == 401
    assert response.get_json()["error"]["code"] == "authentication_required"
    assert lookup_response.get_json()["error"]["code"] == "authentication_required"
    assert documents_response.get_json()["error"]["code"] == "authentication_required"


def test_analysis_route_rejects_invalid_bearer_token():
    app = create_app({"TESTING": True})

    class RejectVerifier:
        def verify(self, token):
            raise AuthenticationError("The access token is invalid or expired.")

    app.extensions["supabase_jwt_verifier"] = RejectVerifier()
    response = app.test_client().post(
        f"/api/documents/{DOCUMENT_ID}/analysis",
        headers={"Authorization": "Bearer invalid-token"},
    )
    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "authentication_failed"


def test_authenticated_analysis_route_returns_saved_analysis():
    app = create_app({"TESTING": True})
    app.extensions["supabase_jwt_verifier"] = type("Verifier", (), {"verify": lambda self, token: USER_A})()

    class RouteService:
        def analyze_document(self, document_id):
            assert document_id == DOCUMENT_ID
            return {"id": "analysis-id", "analysis_json": complete_analysis()}

    app.extensions["policy_analysis_service_factory"] = lambda user_id, token: RouteService()
    response = app.test_client().post(
        f"/api/documents/{DOCUMENT_ID}/analysis",
        headers={"Authorization": "Bearer valid-test-token"},
    )
    assert response.status_code == 201
    assert response.get_json()["data"]["analysis"]["analysis_json"]["sum_insured"] == "₹5 lakh"


def test_history_selected_document_id_reaches_latest_analysis_route_for_verified_user(caplog):
    caplog.set_level("INFO")
    app = create_app({"TESTING": True})
    app.extensions["supabase_jwt_verifier"] = type(
        "Verifier", (), {"verify": lambda self, token: USER_A if token == "user-a-token" else USER_B}
    )()
    calls = []

    class RouteService:
        def get_latest_analysis(self, document_id):
            calls.append((self.user_id, document_id))
            return {"id": "analysis-id", "document_id": document_id, "analysis_json": complete_analysis()}

    def make_service(user_id, access_token):
        service = RouteService()
        service.user_id = user_id
        service.access_token = access_token
        return service

    app.extensions["policy_analysis_service_factory"] = make_service
    selected_document_id = DOCUMENT_ID
    response = app.test_client().get(
        f"/api/documents/{selected_document_id}/analysis",
        headers={"Authorization": "Bearer user-a-token"},
    )

    assert response.status_code == 200
    assert calls == [(USER_A, selected_document_id)]
    assert response.get_json()["data"]["analysis"]["document_id"] == selected_document_id
    assert f"analysis_route_reached method=GET document_id={selected_document_id} authenticated=true" in caplog.text
    assert "analysis_route_completed" in caplog.text
    assert "authentication_verified method=GET route=/api/documents/<document_id>/analysis authenticated=true" in caplog.text
    assert "user-a-token" not in caplog.text


def test_analysis_uses_page_markers_and_persists_owner_document_and_result(caplog):
    caplog.set_level("INFO")
    client = FakeClient()
    docs = FakeDocuments(client=client, pages=[
        {"page_number": 3, "extracted_text": "Exclusion text"},
        {"page_number": 4, "extracted_text": "Waiting period text"},
    ])
    analyzer = FakeAnalyzer(result=complete_analysis(source_page=3))
    app = create_app({"TESTING": True, "GEMINI_MODEL": "gemini-test"})

    with app.app_context():
        service = SupabasePolicyAnalysisService(USER_A, "token", document_service=docs, analyzer=analyzer)
        saved = service.analyze_document(DOCUMENT_ID)

    assert "[Page 3]" in analyzer.seen_text and "[Page 4]" in analyzer.seen_text
    method, path, body, prefer = client.calls[0]
    assert method == "POST" and path.startswith("/rest/v1/policy_analyses?")
    assert body["owner_id"] == USER_A
    assert body["document_id"] == DOCUMENT_ID
    assert body["model_name"] == "gemini-test"
    assert body["analysis_json"]["pre_hospitalisation_coverage"]["duration"] == "30 days"
    assert prefer == "return=representation"
    assert saved["analysis_json"] == body["analysis_json"]
    assert "policy_analysis_stage stage=document_text_retrieved category=none http_status=200" in caplog.text
    assert "policy_analysis_stage stage=database_save_completed category=none http_status=201" in caplog.text


def test_analysis_rejects_source_page_not_present_in_extracted_text():
    client = FakeClient()
    docs = FakeDocuments(client=client, pages=[{"page_number": 3, "extracted_text": "Policy text"}])
    analyzer = FakeAnalyzer(result=complete_analysis(source_page=99))
    app = create_app({"TESTING": True})

    with app.app_context():
        service = SupabasePolicyAnalysisService(USER_A, "token", document_service=docs, analyzer=analyzer)
        with pytest.raises(PolicyAnalysisError) as error:
            service.analyze_document(DOCUMENT_ID)

    assert error.value.code == "invalid_source_page_reference"
    assert client.calls == []


def test_other_users_page_text_is_never_requested():
    client = FakeClient()

    class ReadClient:
        def __init__(self):
            self.calls = []

        def request(self, method, path, **kwargs):
            self.calls.append(path)
            if "/documents?" in path:
                    return [{"id": DOCUMENT_ID, "owner_id": USER_A, "storage_path": "owner/document/file.pdf", "extraction_status": "extracted"}]
            return [{"page_number": 1, "extracted_text": "Private page"}]

    read_client = ReadClient()
    app = Flask(__name__)
    app.config.update(SUPABASE_URL="https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY="public-test-key", SUPABASE_STORAGE_BUCKET="policy-documents")
    with app.app_context():
        documents = SupabaseDocumentService(USER_A, "user-token")
        documents.client = read_client
        _document, pages = documents.get_extracted_pages(DOCUMENT_ID)

    page_query = parse_qs(urlparse(read_client.calls[1]).query)
    assert page_query["owner_id"] == [f"eq.{USER_A}"]
    assert page_query["document_id"] == [f"eq.{DOCUMENT_ID}"]
    assert USER_B not in read_client.calls[1]
    assert pages[0]["extracted_text"] == "Private page"


@pytest.mark.parametrize("status", ["needs_ocr", "encrypted", "empty", "unreadable"])
def test_documents_without_extracted_text_are_not_sent_to_gemini(status):
    analyzer = FakeAnalyzer()
    app = create_app({"TESTING": True})
    with app.app_context():
        service = SupabasePolicyAnalysisService(
            USER_A, "token", document_service=FakeDocuments(status=status, pages=[]), analyzer=analyzer
        )
        with pytest.raises(PolicyAnalysisError) as error:
            service.analyze_document(DOCUMENT_ID)
    assert error.value.code == "document_not_analyzable"
    assert analyzer.seen_text is None


def test_analysis_does_not_persist_when_gemini_fails():
    client = FakeClient()
    docs = FakeDocuments(client=client)
    analyzer = FakeAnalyzer(error=GeminiAnalysisError("gemini_unavailable", "Gemini is unavailable.", 503))
    app = create_app({"TESTING": True})
    with app.app_context():
        service = SupabasePolicyAnalysisService(USER_A, "token", document_service=docs, analyzer=analyzer)
        with pytest.raises(GeminiAnalysisError):
            service.analyze_document(DOCUMENT_ID)
    assert client.calls == []


def test_analysis_save_failure_returns_clear_error():
    client = FakeClient(response=[])
    docs = FakeDocuments(client=client)
    app = create_app({"TESTING": True})
    with app.app_context():
        service = SupabasePolicyAnalysisService(USER_A, "token", document_service=docs, analyzer=FakeAnalyzer())
        with pytest.raises(PolicyAnalysisError) as error:
            service.analyze_document(DOCUMENT_ID)
    assert error.value.code == "analysis_save_failed"


def test_latest_analysis_query_is_scoped_to_verified_owner():
    client = FakeClient()
    docs = FakeDocuments(client=client)
    app = create_app({"TESTING": True})
    with app.app_context():
        service = SupabasePolicyAnalysisService(USER_A, "token", document_service=docs, analyzer=FakeAnalyzer())
        assert service.get_latest_analysis(DOCUMENT_ID) is None
    method, path, _body, _prefer = client.calls[0]
    query = parse_qs(urlparse(path).query)
    assert method == "GET"
    assert query["owner_id"] == [f"eq.{USER_A}"]
    assert query["document_id"] == [f"eq.{DOCUMENT_ID}"]
    assert USER_B not in path


def test_gemini_requires_backend_key():
    with pytest.raises(GeminiAnalysisError) as error:
        GeminiPolicyAnalyzer("", "gemini-test").analyze("Policy text")
    assert error.value.code == "gemini_not_configured"


def test_gemini_rate_limit_is_reported_without_provider_body(monkeypatch):
    def rate_limited(*_args, **_kwargs):
        raise urllib.error.HTTPError("https://gemini.invalid", 429, "rate limited", {}, None)

    monkeypatch.setattr("app.services.gemini_analysis_service.urllib.request.urlopen", rate_limited)
    with pytest.raises(GeminiAnalysisError) as error:
        GeminiPolicyAnalyzer("fake-test-key", "gemini-test").analyze("Policy text")
    assert error.value.code == "gemini_quota_or_rate_limited"
    assert error.value.upstream_status == 429
    assert "fake-test-key" not in error.value.message


@pytest.mark.parametrize(
    "detail_type, expected_code",
    [
        ("type.googleapis.com/google.rpc.QuotaFailure", "gemini_quota_exceeded"),
        ("type.googleapis.com/google.rpc.RetryInfo", "gemini_rate_limited"),
    ],
)
def test_gemini_429_classifies_quota_and_rate_limit_without_provider_body(monkeypatch, detail_type, expected_code):
    body = json.dumps({"error": {"details": [{"@type": detail_type, "private": "do-not-return"}]}}).encode()

    def quota_response(*_args, **_kwargs):
        raise urllib.error.HTTPError("https://gemini.invalid", 429, "limited", {}, io.BytesIO(body))

    monkeypatch.setattr("app.services.gemini_analysis_service.urllib.request.urlopen", quota_response)
    with pytest.raises(GeminiAnalysisError) as error:
        GeminiPolicyAnalyzer("fake-test-key", "gemini-test").analyze("Private policy text")

    assert error.value.code == expected_code
    assert error.value.status_code == 429
    assert error.value.upstream_status == 429
    assert "do-not-return" not in error.value.message
    assert "Private policy text" not in error.value.message


@pytest.mark.parametrize("status", [401, 403])
def test_gemini_rejects_invalid_or_unauthorized_key_safely(monkeypatch, status):
    def rejected(*_args, **_kwargs):
        raise urllib.error.HTTPError("https://gemini.invalid", status, "denied", {}, None)

    monkeypatch.setattr("app.services.gemini_analysis_service.urllib.request.urlopen", rejected)
    with pytest.raises(GeminiAnalysisError) as error:
        GeminiPolicyAnalyzer("fake-test-key", "gemini-test").analyze("Policy text")
    assert error.value.code == "gemini_access_denied"
    assert error.value.status_code == 502
    assert "fake-test-key" not in error.value.message


def test_gemini_request_rejection_preserves_status_but_not_provider_body(monkeypatch):
    def rejected(*_args, **_kwargs):
        raise urllib.error.HTTPError("https://gemini.invalid", 400, "bad request", {}, io.BytesIO(b"private provider details"))

    monkeypatch.setattr("app.services.gemini_analysis_service.urllib.request.urlopen", rejected)
    with pytest.raises(GeminiAnalysisError) as error:
        GeminiPolicyAnalyzer("fake-test-key", "missing-model").analyze("Private policy text")

    assert error.value.code == "gemini_request_rejected"
    assert error.value.status_code == 502
    assert error.value.upstream_status == 400
    assert "private provider details" not in error.value.message
    assert "Private policy text" not in error.value.message


def test_gemini_provider_failure_preserves_status_without_provider_body(monkeypatch, caplog):
    caplog.set_level("INFO")
    def unavailable(*_args, **_kwargs):
        raise urllib.error.HTTPError("https://gemini.invalid", 503, "unavailable", {}, io.BytesIO(b"private detail"))

    monkeypatch.setattr("app.services.gemini_analysis_service.urllib.request.urlopen", unavailable)
    with pytest.raises(GeminiAnalysisError) as error:
        GeminiPolicyAnalyzer("fake-test-key", "gemini-test").analyze("Private policy text")

    assert error.value.code == "gemini_provider_error"
    assert error.value.upstream_status == 503
    assert "private detail" not in error.value.message
    assert "Private policy text" not in error.value.message
    assert "policy_analysis_stage stage=gemini_response_received category=provider_error http_status=503" in caplog.text
    assert "private detail" not in caplog.text
    assert "Private policy text" not in caplog.text


def test_gemini_timeout_is_reported_safely(monkeypatch):
    monkeypatch.setattr(
        "app.services.gemini_analysis_service.urllib.request.urlopen",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(TimeoutError()),
    )
    with pytest.raises(GeminiAnalysisError) as error:
        GeminiPolicyAnalyzer("fake-test-key", "gemini-test").analyze("Policy text")
    assert error.value.code == "gemini_timeout"
    assert error.value.status_code == 504
    assert "fake-test-key" not in error.value.message


def test_gemini_request_is_stateless_and_malformed_provider_json_is_safe(monkeypatch):
    seen = {}

    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self):
            return b"not json"

    def respond(request, timeout):
        seen["body"] = json.loads(request.data)
        seen["timeout"] = timeout
        return Response()

    monkeypatch.setattr("app.services.gemini_analysis_service.urllib.request.urlopen", respond)
    with pytest.raises(GeminiAnalysisError) as error:
        GeminiPolicyAnalyzer("fake-test-key", "gemini-test", timeout_seconds=7).analyze("Policy text")
    assert error.value.code == "gemini_invalid_response"
    assert seen["body"]["store"] is False
    assert seen["body"]["model"] == "gemini-test"
    assert seen["timeout"] == 7


def test_gemini_rejects_incomplete_structured_response(monkeypatch):
    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self):
            return json.dumps({"output_text": '{"policy_name":"Only one field"}'}).encode()

    monkeypatch.setattr("app.services.gemini_analysis_service.urllib.request.urlopen", lambda *_args, **_kwargs: Response())
    with pytest.raises(GeminiAnalysisError) as error:
        GeminiPolicyAnalyzer("fake-test-key", "gemini-test").analyze("Policy text")
    assert error.value.code == "incomplete_analysis"


def test_gemini_parses_documented_interactions_rest_model_output(monkeypatch, caplog):
    caplog.set_level("INFO")

    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def getcode(self):
            return 200

        def read(self):
            return json.dumps({
                "id": "redacted-test-id",
                "status": "completed",
                "steps": [
                    {"type": "thought", "signature": "private"},
                    {"type": "model_output", "content": [
                        {"type": "text", "text": json.dumps(complete_analysis())}
                    ]},
                ],
                "object": "interaction",
            }).encode()

    monkeypatch.setattr("app.services.gemini_analysis_service.urllib.request.urlopen", lambda *_args, **_kwargs: Response())
    assert GeminiPolicyAnalyzer("fake-test-key", "gemini-test").analyze("Policy text") == complete_analysis()
    assert "policy_analysis_stage stage=gemini_request_started category=none http_status=none" in caplog.text
    assert "policy_analysis_stage stage=gemini_response_received category=none http_status=200" in caplog.text
    assert "policy_analysis_stage stage=gemini_parsing_completed category=none http_status=none" in caplog.text
    assert "private" not in caplog.text


def test_gemini_reports_empty_interactions_model_output_safely(monkeypatch, caplog):
    caplog.set_level("INFO")

    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self):
            return json.dumps({"status": "completed", "steps": [{"type": "thought"}]}).encode()

    monkeypatch.setattr("app.services.gemini_analysis_service.urllib.request.urlopen", lambda *_args, **_kwargs: Response())
    with pytest.raises(GeminiAnalysisError) as error:
        GeminiPolicyAnalyzer("fake-test-key", "gemini-test").analyze("Private policy text")

    assert error.value.code == "gemini_empty_response"
    assert "policy_analysis_stage stage=gemini_parsing_failed category=gemini_empty_response http_status=none" in caplog.text
    assert "Private policy text" not in caplog.text


def test_gemini_reports_unexpected_interactions_structure_separately(monkeypatch, caplog):
    caplog.set_level("INFO")

    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self):
            return json.dumps({"status": "completed", "result": "ignored"}).encode()

    monkeypatch.setattr("app.services.gemini_analysis_service.urllib.request.urlopen", lambda *_args, **_kwargs: Response())
    with pytest.raises(GeminiAnalysisError) as error:
        GeminiPolicyAnalyzer("fake-test-key", "gemini-test").analyze("Policy text")

    assert error.value.code == "gemini_unexpected_response"
    assert "policy_analysis_stage stage=gemini_parsing_failed category=gemini_unexpected_response http_status=none" in caplog.text


def test_gemini_rejects_malformed_generated_json_separately(monkeypatch):
    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self):
            return json.dumps({"output_text": "not-json"}).encode()

    monkeypatch.setattr("app.services.gemini_analysis_service.urllib.request.urlopen", lambda *_args, **_kwargs: Response())
    with pytest.raises(GeminiAnalysisError) as error:
        GeminiPolicyAnalyzer("fake-test-key", "gemini-test").analyze("Private policy text")

    assert error.value.code == "gemini_malformed_output"
    assert "Private policy text" not in error.value.message


def test_analysis_route_logs_gemini_category_and_http_status_only(caplog):
    caplog.set_level("INFO")
    api_key_marker = "do-not-log-gemini-key"
    app = create_app({"TESTING": True, "GEMINI_API_KEY": api_key_marker, "GEMINI_MODEL": "gemini-test"})
    app.extensions["supabase_jwt_verifier"] = type("Verifier", (), {"verify": lambda self, token: USER_A})()

    class FailedAnalysis:
        def analyze_document(self, _document_id):
            raise GeminiAnalysisError(
                "gemini_access_denied",
                "Gemini rejected the backend API key.",
                502,
                403,
            )

    app.extensions["policy_analysis_service_factory"] = lambda _user_id, _token: FailedAnalysis()
    response = app.test_client().post(
        f"/api/documents/{DOCUMENT_ID}/analysis",
        headers={"Authorization": "Bearer test-auth-token"},
    )

    assert response.status_code == 502
    assert response.get_json()["error"]["code"] == "gemini_access_denied"
    assert "policy_analysis_stage stage=flask_app_created category=none http_status=none" in caplog.text
    assert "policy_analysis_stage stage=analysis_request_received category=none http_status=none" in caplog.text
    assert "policy_analysis_stage stage=analysis_failed category=gemini_access_denied http_status=403" in caplog.text
    assert "test-auth-token" not in caplog.text
    assert api_key_marker not in caplog.text


def test_analysis_route_logs_database_failure_category_and_http_status(caplog):
    app = create_app({"TESTING": True})
    app.extensions["supabase_jwt_verifier"] = type("Verifier", (), {"verify": lambda self, token: USER_A})()

    class FailedAnalysis:
        def analyze_document(self, _document_id):
            raise SupabaseDocumentError("supabase_request_failed", "The save failed safely.", 502, 400)

    app.extensions["policy_analysis_service_factory"] = lambda _user_id, _token: FailedAnalysis()
    response = app.test_client().post(
        f"/api/documents/{DOCUMENT_ID}/analysis",
        headers={"Authorization": "Bearer test-auth-token"},
    )

    assert response.status_code == 502
    assert response.get_json()["error"]["code"] == "supabase_request_failed"
    assert "policy_analysis_stage stage=analysis_failed category=supabase_request_failed http_status=400" in caplog.text
    assert "test-auth-token" not in caplog.text
