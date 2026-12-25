from io import BytesIO

import pytest
from reportlab.pdfgen import canvas

from app import create_app
from app.config import BACKEND_ENV_PATH, load_config
from app.routes.external_api import MAX_ANALYSIS_TEXT_CHARACTERS
from app.services.gemini_analysis_service import GeminiAnalysisError

API_KEY = "test-only-external-api-key-for-tests-123456"


def complete_analysis(policy_name="Test Plan", source_page=1):
    return {
        "policy_name": policy_name,
        "policy_type": "Health insurance",
        "sum_insured": "₹5 lakh",
        "coverage_benefits": [{"name": "Hospitalisation", "details": "In-patient care", "source_pages": [source_page]}],
        "waiting_periods": [{"type": "Pre-existing disease", "duration": "36 months", "details": "Waiting period applies", "source_pages": [source_page]}],
        "exclusions": [{"item": "Cosmetic treatment", "details": "Excluded", "source_pages": [source_page]}],
        "limitations_and_sub_limits": [{"item": "Room rent", "limit": "1% per day", "details": "Sub-limit applies", "source_pages": [source_page]}],
        "important_conditions": [{"condition": "Claim notice", "details": "Prompt notice required", "source_pages": [source_page]}],
        "pre_hospitalisation_coverage": {"status": "specified", "duration": "30 days", "details": "Before admission", "source_pages": [source_page]},
        "post_hospitalisation_coverage": {"status": "not_specified", "duration": "", "details": "", "source_pages": []},
    }


def make_pdf(text="Policy benefits and waiting periods"):
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer)
    pdf.drawString(72, 720, text)
    pdf.save()
    return buffer.getvalue()


@pytest.fixture()
def client():
    app = create_app({"TESTING": True, "EXTERNAL_API_KEY": API_KEY})
    return app.test_client()


@pytest.mark.parametrize(
    "method,path",
    [
        ("get", "/external-api/health"),
        ("post", "/external-api/pdf/extract"),
        ("post", "/external-api/analyze"),
        ("post", "/external-api/compare"),
    ],
)
@pytest.mark.parametrize("provided_key", [None, "wrong-test-key"])
def test_external_endpoints_reject_missing_or_invalid_api_keys(client, method, path, provided_key):
    headers = {"X-API-Key": provided_key} if provided_key else None
    response = getattr(client, method)(path, headers=headers)

    assert response.status_code == 401
    assert response.is_json
    assert response.get_json() == {
        "success": False,
        "error": {"code": "authentication_failed", "message": "A valid API key is required."},
    }


def test_external_endpoints_return_safe_error_when_api_key_is_not_configured():
    app = create_app({"TESTING": True, "EXTERNAL_API_KEY": ""})

    response = app.test_client().get("/external-api/health")

    assert response.status_code == 503
    assert response.get_json()["error"]["code"] == "external_api_not_configured"


def test_external_api_rejects_weak_configured_key():
    app = create_app({"TESTING": True, "EXTERNAL_API_KEY": "short-test-key"})

    response = app.test_client().get("/external-api/health", headers={"X-API-Key": "short-test-key"})

    assert response.status_code == 503
    assert response.get_json()["error"]["code"] == "external_api_not_configured"


def test_external_api_key_safe_diagnostic_reports_only_presence_and_length(monkeypatch):
    monkeypatch.setenv("EXTERNAL_API_KEY", API_KEY)
    config = load_config()
    diagnostic = {
        "configured": bool(config["EXTERNAL_API_KEY"]),
        "length": len(config["EXTERNAL_API_KEY"]),
    }

    assert BACKEND_ENV_PATH.name == ".env"
    assert BACKEND_ENV_PATH.parent.name == "backend"
    assert diagnostic == {"configured": True, "length": len(API_KEY)}
    assert set(diagnostic) == {"configured", "length"}


def test_external_auth_logs_never_include_supplied_key(client, caplog):
    secret_marker = API_KEY

    response = client.get("/external-api/health", headers={"X-API-Key": "wrong-test-key"})

    assert response.status_code == 401
    assert "external_api_auth_failed category=missing_or_invalid_key" in caplog.text
    assert secret_marker not in caplog.text
    assert "wrong-test-key" not in caplog.text


def test_external_health_accepts_valid_key_and_returns_standard_response(client):
    response = client.get("/external-api/health", headers={"X-API-Key": API_KEY})

    assert response.status_code == 200
    assert response.get_json() == {"success": True, "data": {"status": "ok", "authenticated": True}}


def test_external_pdf_extract_accepts_valid_key_and_returns_page_text(client):
    response = client.post(
        "/external-api/pdf/extract",
        data={"file": (BytesIO(make_pdf()), "member-plan.pdf", "application/pdf")},
        content_type="multipart/form-data",
        headers={"X-API-Key": API_KEY},
    )

    assert response.status_code == 200
    body = response.get_json()
    assert body["success"] is True
    assert body["data"]["filename"] == "member-plan.pdf"
    assert body["data"]["extraction_status"] == "extracted"
    assert "Policy benefits and waiting periods" in body["data"]["pages"][0]["text"]


@pytest.mark.parametrize(
    "data,content_type,expected_status,expected_code",
    [
        ({}, "multipart/form-data", 400, "missing_file"),
        ({"file": (BytesIO(b"not a pdf"), "policy.txt", "text/plain")}, "multipart/form-data", 415, "invalid_file_extension"),
        ({"file": (BytesIO(make_pdf()), "policy.pdf", "text/plain")}, "multipart/form-data", 415, "invalid_mime_type"),
        ({"file": (BytesIO(b"not a pdf"), "policy.pdf", "application/pdf")}, "multipart/form-data", 422, "invalid_pdf_signature"),
    ],
)
def test_external_pdf_extract_validates_uploads(client, data, content_type, expected_status, expected_code):
    response = client.post(
        "/external-api/pdf/extract",
        data=data,
        content_type=content_type,
        headers={"X-API-Key": API_KEY},
    )

    assert response.status_code == expected_status
    assert response.get_json()["error"]["code"] == expected_code


def test_external_analyze_accepts_valid_key_and_validates_page_sources(client, monkeypatch):
    received_text = []

    class FakeAnalyzer:
        def __init__(self, _api_key, _model, timeout_seconds=120):
            pass

        def analyze(self, text):
            received_text.append(text)
            return complete_analysis("Atlas External Plan")

    monkeypatch.setattr("app.routes.external_api.GeminiPolicyAnalyzer", FakeAnalyzer)
    response = client.post(
        "/external-api/analyze",
        json={"pages": [{"page_number": 1, "text": "Hospitalisation benefit details"}]},
        headers={"X-API-Key": API_KEY},
    )

    assert response.status_code == 200
    assert response.get_json()["data"]["analysis"]["policy_name"] == "Atlas External Plan"
    assert received_text == ["[Page 1]\nHospitalisation benefit details"]


def test_external_analyze_rejects_source_pages_not_present_in_request(client, monkeypatch):
    class FakeAnalyzer:
        def __init__(self, _api_key, _model, timeout_seconds=120):
            pass

        def analyze(self, _text):
            return complete_analysis(source_page=2)

    monkeypatch.setattr("app.routes.external_api.GeminiPolicyAnalyzer", FakeAnalyzer)
    response = client.post(
        "/external-api/analyze",
        json={"pages": [{"page_number": 1, "text": "Policy text"}]},
        headers={"X-API-Key": API_KEY},
    )

    assert response.status_code == 502
    assert response.get_json()["error"]["code"] == "invalid_source_page_reference"


@pytest.mark.parametrize(
    "body,expected_status,expected_code",
    [
        ({}, 400, "invalid_request"),
        ({"pages": [{"page_number": 0, "text": "Policy"}]}, 400, "invalid_request"),
        ({"pages": [{"page_number": 1, "text": "  "}]}, 422, "no_extracted_text"),
        ({"pages": [{"page_number": 1, "text": "A"}, {"page_number": 1, "text": "B"}]}, 400, "invalid_request"),
    ],
)
def test_external_analyze_validates_requests(client, body, expected_status, expected_code):
    response = client.post("/external-api/analyze", json=body, headers={"X-API-Key": API_KEY})

    assert response.status_code == expected_status
    assert response.get_json()["error"]["code"] == expected_code


def test_external_analyze_rejects_oversized_policy_text(client):
    response = client.post(
        "/external-api/analyze",
        json={"pages": [{"page_number": 1, "text": "x" * MAX_ANALYSIS_TEXT_CHARACTERS}]},
        headers={"X-API-Key": API_KEY},
    )

    assert response.status_code == 413
    assert response.get_json()["error"]["code"] == "policy_text_too_large"


def test_external_analyze_rejects_malformed_json(client):
    response = client.post(
        "/external-api/analyze",
        data="{not-json",
        content_type="application/json",
        headers={"X-API-Key": API_KEY},
    )

    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == "invalid_request"


def test_external_analyze_returns_safe_provider_error(client, monkeypatch):
    class FailedAnalyzer:
        def __init__(self, _api_key, _model, timeout_seconds=120):
            pass

        def analyze(self, _text):
            raise GeminiAnalysisError("gemini_not_configured", "Policy analysis is not configured.", 503)

    monkeypatch.setattr("app.routes.external_api.GeminiPolicyAnalyzer", FailedAnalyzer)
    response = client.post(
        "/external-api/analyze",
        json={"pages": [{"page_number": 1, "text": "Policy text"}]},
        headers={"X-API-Key": API_KEY},
    )

    assert response.status_code == 503
    assert response.get_json()["error"]["code"] == "gemini_not_configured"
    assert API_KEY not in response.get_data(as_text=True)


def test_external_compare_accepts_valid_key_and_returns_policy_comparison(client):
    response = client.post(
        "/external-api/compare",
        json={
            "policy_a": {"name": "Plan A.pdf", "analysis": complete_analysis("Atlas Silver")},
            "policy_b": {"name": "Plan B.pdf", "analysis": complete_analysis("Atlas Gold")},
        },
        headers={"X-API-Key": API_KEY},
    )

    assert response.status_code == 200
    comparison = response.get_json()["data"]["comparison"]
    assert comparison["documents"]["left"]["filename"] == "Plan A.pdf"
    assert comparison["documents"]["right"]["filename"] == "Plan B.pdf"
    assert {section["title"] for section in comparison["sections"]} >= {
        "Policy overview", "Coverage benefits", "Waiting periods", "Exclusions", "Limitations and sub-limits"
    }
    benefits = next(section for section in comparison["sections"] if section["title"] == "Coverage benefits")
    assert benefits["rows"][0]["left"]["source_pages"] == [1]


@pytest.mark.parametrize(
    "body,expected_code",
    [
        ({}, "invalid_request"),
        ({"policy_a": {"analysis": {}}, "policy_b": {"analysis": {}}}, "invalid_analysis"),
        ({"policy_a": {"name": " ", "analysis": complete_analysis()}, "policy_b": {"analysis": complete_analysis()}}, "invalid_request"),
    ],
)
def test_external_compare_validates_requests(client, body, expected_code):
    response = client.post("/external-api/compare", json=body, headers={"X-API-Key": API_KEY})

    assert response.status_code == 400
    assert response.get_json()["error"]["code"] == expected_code
