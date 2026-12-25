from urllib.parse import parse_qs, urlparse

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from flask import Flask

from app import create_app
from app.auth import AuthenticationError, SupabaseJWTVerifier, _safe_token_diagnostics
from app.services.supabase_document_service import SupabaseDocumentService

USER_A = "11111111-1111-4111-8111-111111111111"
USER_B = "22222222-2222-4222-8222-222222222222"


def test_documents_reject_missing_bearer_token():
    app = create_app({"TESTING": True})
    response = app.test_client().get("/api/documents")
    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "authentication_required"


def test_history_rejects_unauthorized_access():
    app = create_app({"TESTING": True})
    response = app.test_client().get("/api/documents/history")

    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "authentication_required"


def test_documents_reject_invalid_token_when_configured():
    app = create_app({"TESTING": True, "SUPABASE_URL": "https://example.supabase.co", "SUPABASE_PUBLISHABLE_KEY": "public-test-key"})

    class RejectVerifier:
        def verify(self, token):
            raise AuthenticationError("The access token is invalid or expired.")

    app.extensions["supabase_jwt_verifier"] = RejectVerifier()
    response = app.test_client().get("/api/documents", headers={"Authorization": "Bearer invalid"})
    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "authentication_failed"


def test_verifier_checks_signature_issuer_audience_and_expiry(monkeypatch):
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_key = private_key.public_key()
    project_url = "https://example.supabase.co"
    verifier = SupabaseJWTVerifier(project_url, "public-test-key")

    class SigningKey:
        key = public_key

    class LocalJwks:
        def __init__(self, url):
            assert url == f"{project_url}/auth/v1/.well-known/jwks.json"

        def get_signing_key_from_jwt(self, token):
            return SigningKey()

    monkeypatch.setattr(jwt, "PyJWKClient", LocalJwks)
    claims = {"sub": USER_A, "iss": f"{project_url}/auth/v1", "aud": "authenticated", "exp": 4102444800}
    token = jwt.encode(claims, private_key, algorithm="RS256", headers={"kid": "test-key"})
    assert verifier.verify(token) == USER_A

    wrong_private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    invalid_signature_token = jwt.encode(claims, wrong_private_key, algorithm="RS256", headers={"kid": "test-key"})
    with pytest.raises(AuthenticationError) as error:
        verifier.verify(invalid_signature_token)
    assert error.value.category == "signature_invalid"


def test_legacy_hs256_verification_still_uses_supabase_user_endpoint(monkeypatch):
    project_url = "https://example.supabase.co"
    verifier = SupabaseJWTVerifier(project_url, "public-test-key")
    token = jwt.encode(
        {"sub": USER_A, "iss": f"{project_url}/auth/v1", "aud": "authenticated", "exp": 4102444800},
        "legacy-test-secret-with-more-than-32-bytes",
        algorithm="HS256",
    )
    captured = []

    class FakeResponse:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def read(self):
            return f'{{"id":"{USER_A}"}}'.encode()

    def fake_urlopen(request, timeout):
        captured.append((request.full_url, request.get_header("Authorization"), timeout))
        return FakeResponse()

    monkeypatch.setattr("app.auth.urllib.request.urlopen", fake_urlopen)

    assert verifier.verify(token) == USER_A
    assert captured == [(f"{project_url}/auth/v1/user", f"Bearer {token}", 10)]


@pytest.mark.parametrize(
    "claim_overrides, expected_category",
    [
        ({"exp": 1}, "token_expired"),
        ({"iss": "https://different-project.supabase.co/auth/v1"}, "issuer_mismatch"),
        ({"aud": "anon"}, "audience_mismatch"),
    ],
    ids=["expired", "wrong-issuer", "wrong-audience"],
)
def test_verifier_rejects_expired_or_wrong_project_claims(monkeypatch, claim_overrides, expected_category):
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    project_url = "https://example.supabase.co"
    verifier = SupabaseJWTVerifier(project_url, "public-test-key")

    class SigningKey:
        key = private_key.public_key()

    class LocalJwks:
        def __init__(self, url):
            assert url == f"{project_url}/auth/v1/.well-known/jwks.json"

        def get_signing_key_from_jwt(self, token):
            return SigningKey()

    monkeypatch.setattr(jwt, "PyJWKClient", LocalJwks)
    claims = {
        "sub": USER_A,
        "iss": f"{project_url}/auth/v1",
        "aud": "authenticated",
        "exp": 4102444800,
    }
    claims.update(claim_overrides)
    token = jwt.encode(claims, private_key, algorithm="RS256", headers={"kid": "test-key"})

    with pytest.raises(AuthenticationError) as error:
        verifier.verify(token)
    assert error.value.category == expected_category


def test_auth_middleware_logs_failure_category_without_token(caplog):
    app = create_app({"TESTING": True})

    class RejectVerifier:
        def verify(self, _token):
            raise AuthenticationError(category="token_expired")

    app.extensions["supabase_jwt_verifier"] = RejectVerifier()
    private_marker = "do-not-log-this-token"
    response = app.test_client().get(
        "/api/documents",
        headers={"Authorization": f"Bearer {private_marker}"},
    )

    assert response.status_code == 401
    assert "supabase_auth_failure category=token_expired" in caplog.text
    assert "algorithm=unknown" in caplog.text
    assert "expiry_state=unknown" in caplog.text
    assert private_marker not in caplog.text


def test_safe_auth_diagnostics_report_validation_states_without_claim_values():
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    project_url = "https://example.supabase.co"
    token = jwt.encode(
        {
            "sub": USER_A,
            "iss": f"{project_url}/auth/v1",
            "aud": "authenticated",
            "exp": 4102444800,
        },
        private_key,
        algorithm="RS256",
        headers={"kid": "diagnostic-test-key"},
    )

    diagnostic = _safe_token_diagnostics(token, f"{project_url}/auth/v1")

    assert diagnostic == {
        "algorithm": "RS256",
        "kid_present": "true",
        "issuer_match": "true",
        "audience_match": "true",
        "expiry_state": "valid_window",
    }
    assert token not in repr(diagnostic)


@pytest.mark.parametrize(
    "header, expected_category",
    [
        ({"alg": "ES256"}, "signing_key_id_missing"),
        ({"alg": "ES256", "kid": "non-secret-test-kid"}, "signing_key_not_found"),
    ],
)
def test_verifier_classifies_jwks_key_mismatch_without_logging_key_id(monkeypatch, caplog, header, expected_category):
    verifier = SupabaseJWTVerifier("https://example.supabase.co", "public-test-key")
    monkeypatch.setattr(jwt, "get_unverified_header", lambda _token: header)

    class MissingKey:
        def __init__(self, _url):
            pass

        def get_signing_key_from_jwt(self, _token):
            raise jwt.PyJWKClientError("key detail must not be logged")

    monkeypatch.setattr(jwt, "PyJWKClient", MissingKey)
    with pytest.raises(AuthenticationError) as error:
        verifier.verify("opaque-test-token")

    assert error.value.category == expected_category
    assert "key detail" not in caplog.text
    assert "non-secret-test-kid" not in caplog.text


def test_verifier_classifies_jwks_transport_failure(monkeypatch):
    verifier = SupabaseJWTVerifier("https://example.supabase.co", "public-test-key")
    monkeypatch.setattr(jwt, "get_unverified_header", lambda _token: {"alg": "ES256", "kid": "test-kid"})

    class UnavailableJwks:
        def __init__(self, _url):
            pass

        def get_signing_key_from_jwt(self, _token):
            raise jwt.PyJWKClientConnectionError("transport detail must not be logged")

    monkeypatch.setattr(jwt, "PyJWKClient", UnavailableJwks)
    with pytest.raises(AuthenticationError) as error:
        verifier.verify("opaque-test-token")

    assert error.value.category == "jwks_unavailable"


def test_document_list_query_is_scoped_to_verified_identity():
    app = Flask(__name__)
    app.config.update(SUPABASE_URL="https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY="public-test-key", SUPABASE_STORAGE_BUCKET="policy-documents")
    captured = []

    class CaptureClient:
        def request(self, method, path, **kwargs):
            captured.append((method, path))
            return []

    with app.app_context():
        service = SupabaseDocumentService(USER_A, "verified-user-token")
        service.client = CaptureClient()
        service.list_documents()

    method, path = captured[0]
    assert method == "GET"
    assert parse_qs(urlparse(path).query)["owner_id"] == [f"eq.{USER_A}"]
    assert USER_B not in path


def test_history_document_and_analysis_queries_are_scoped_to_verified_identity():
    app = Flask(__name__)
    app.config.update(SUPABASE_URL="https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY="public-test-key", SUPABASE_STORAGE_BUCKET="policy-documents")
    captured = []

    class CaptureClient:
        def request(self, method, path, **kwargs):
            captured.append((method, path))
            query = parse_qs(urlparse(path).query)
            if "documents" in path:
                return [{"id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "filename": "policy.pdf", "uploaded_at": "2026-01-01T00:00:00Z"}]
            return [{"id": "analysis-1", "document_id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "created_at": "2026-01-02T00:00:00Z"}]

    with app.app_context():
        service = SupabaseDocumentService(USER_A, "verified-user-token")
        service.client = CaptureClient()
        history = service.list_history()

    assert len(history) == 1
    assert history[0]["analysis_status"] == "complete"
    assert history[0]["analysis"]["id"] == "analysis-1"
    for method, path in captured:
        assert method == "GET"
        assert parse_qs(urlparse(path).query)["owner_id"] == [f"eq.{USER_A}"]
        assert USER_B not in path


def test_document_lookup_does_not_return_another_users_document(caplog):
    caplog.set_level("INFO")
    document_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
    app = Flask(__name__)
    app.config.update(SUPABASE_URL="https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY="public-test-key", SUPABASE_STORAGE_BUCKET="policy-documents")
    captured = []

    class CaptureClient:
        def request(self, method, path, **kwargs):
            captured.append(path)
            return []

    with app.app_context():
        service = SupabaseDocumentService(USER_A, "verified-user-token")
        service.client = CaptureClient()
        with pytest.raises(Exception) as error:
            service.get_document(document_id)
        assert getattr(error.value, "status_code", None) == 404

    query = parse_qs(urlparse(captured[0]).query)
    assert query["owner_id"] == [f"eq.{USER_A}"]
    assert query["id"] == [f"eq.{document_id}"]
    assert f"document_lookup_completed document_id={document_id} row_found=false owner_match=unknown" in caplog.text
    assert "verified-user-token" not in caplog.text


def test_history_document_id_is_canonicalized_and_owner_scoped_for_analysis_lookup():
    document_id = "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA"
    canonical_id = document_id.lower()
    app = Flask(__name__)
    app.config.update(SUPABASE_URL="https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY="public-test-key", SUPABASE_STORAGE_BUCKET="policy-documents")
    captured = []

    class CaptureClient:
        def request(self, method, path, **kwargs):
            captured.append((method, path))
            return [{"id": canonical_id, "owner_id": USER_A, "storage_path": f"{USER_A}/{canonical_id}/{canonical_id}.pdf"}]

    with app.app_context():
        service = SupabaseDocumentService(USER_A, "verified-user-token")
        service.client = CaptureClient()
        document = service.get_document(document_id)

    method, path = captured[0]
    query = parse_qs(urlparse(path).query)
    assert method == "GET"
    assert query["id"] == [f"eq.{canonical_id}"]
    assert query["owner_id"] == [f"eq.{USER_A}"]
    assert document["id"] == canonical_id


def test_document_lookup_reports_owner_match_without_logging_owner_id(caplog):
    caplog.set_level("INFO")
    document_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
    app = Flask(__name__)
    app.config.update(SUPABASE_URL="https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY="public-test-key", SUPABASE_STORAGE_BUCKET="policy-documents")

    class CaptureClient:
        def request(self, _method, _path, **_kwargs):
            return [{"id": document_id, "owner_id": USER_A, "storage_path": f"{USER_A}/{document_id}/{document_id}.pdf"}]

    with app.app_context():
        service = SupabaseDocumentService(USER_A, "do-not-log-this-token")
        service.client = CaptureClient()
        service.get_document(document_id)

    assert f"document_lookup_completed document_id={document_id} returned_document_id={document_id} row_found=true owner_match=True" in caplog.text
    assert USER_A not in caplog.text
    assert "do-not-log-this-token" not in caplog.text


def test_document_lookup_rejects_owner_mismatch_and_logs_only_boolean(caplog):
    caplog.set_level("INFO")
    document_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
    app = Flask(__name__)
    app.config.update(SUPABASE_URL="https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY="public-test-key", SUPABASE_STORAGE_BUCKET="policy-documents")

    class CaptureClient:
        def __init__(self):
            self.path = ""

        def request(self, _method, path, **_kwargs):
            self.path = path
            return [{"id": document_id, "owner_id": USER_B, "storage_path": f"{USER_B}/{document_id}/{document_id}.pdf"}]

    with app.app_context():
        service = SupabaseDocumentService(USER_A, "do-not-log-this-token")
        service.client = CaptureClient()
        with pytest.raises(Exception) as error:
            service.get_document(document_id)
        query = parse_qs(urlparse(service.client.path).query)

    assert getattr(error.value, "status_code", None) == 404
    assert query["owner_id"] == [f"eq.{USER_A}"]
    assert "row_found=true owner_match=False" in caplog.text
    assert USER_A not in caplog.text and USER_B not in caplog.text
    assert "do-not-log-this-token" not in caplog.text


def test_health_remains_public():
    app = create_app({"TESTING": True})
    assert app.test_client().get("/api/health").status_code == 200


