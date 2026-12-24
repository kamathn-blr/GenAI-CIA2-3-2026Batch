from conftest import logged_client
from io import BytesIO

import pytest
from reportlab.pdfgen import canvas

from frontend_app import app
from routes import external_api_routes
from services.gemini_service import FIELDS, MISSING


def make_pdf(text="Policy coverage details"):
    stream = BytesIO()
    pdf = canvas.Canvas(stream)
    pdf.drawString(72, 720, text)
    pdf.save()
    return stream.getvalue()


def analysis(text="Not mentioned in the uploaded document.", page=None):
    return {field: [{"text": text, "page": page}] for field in FIELDS}


@pytest.fixture
def api_key(monkeypatch):
    key = "test-external-api-key-never-use-in-production"
    monkeypatch.setenv("APP_API_KEY", key)
    return key


@pytest.mark.parametrize("method,path", [
    ("get", "/external-api/health"),
    ("post", "/external-api/pdf/extract"),
    ("post", "/external-api/analyze"),
    ("post", "/external-api/compare"),
])
def test_external_routes_reject_missing_and_invalid_bearer_keys(api_key, method, path):
    client = logged_client(app)
    for header in (None, "Basic something", "Bearer wrong-key", "Bearer  "):
        headers = {"Authorization": header} if header else None
        response = getattr(client, method)(path, headers=headers)
        assert response.status_code == 401
        assert response.json["success"] is False
        assert "WWW-Authenticate" in response.headers
        assert api_key not in response.get_data(as_text=True)


def test_external_routes_fail_closed_when_server_key_is_not_configured(monkeypatch):
    monkeypatch.delenv("APP_API_KEY", raising=False)
    response = logged_client(app).get(
        "/external-api/health", headers={"Authorization": "Bearer anything"})
    assert response.status_code == 503
    assert response.json["success"] is False
    assert "not configured" in response.json["message"]


def test_valid_bearer_key_allows_stateless_external_health_and_pdf_extraction(api_key):
    client = logged_client(app)
    headers = {"Authorization": f"Bearer {api_key}"}
    health = client.get("/external-api/health", headers=headers)
    assert health.status_code == 200
    assert health.json["data"]["status"] == "ok"

    response = client.post("/external-api/pdf/extract", headers=headers,
                           data={"file": (BytesIO(make_pdf()), "policy.pdf")})
    assert response.status_code == 200
    assert response.json["data"]["pages"][0]["text"] == "Policy coverage details"


def test_external_analysis_and_comparison_reuse_services_without_creating_owned_records(
        api_key, monkeypatch):
    calls = []

    def fake_analysis(pages):
        calls.append(pages)
        return analysis("Policy wording from the uploaded document.", 1)

    monkeypatch.setattr(external_api_routes, "analyze_policy", fake_analysis)
    client = logged_client(app)
    headers = {"Authorization": f"Bearer {api_key}"}

    single = client.post("/external-api/analyze", headers=headers,
                         data={"file": (BytesIO(make_pdf()), "plan.pdf")})
    assert single.status_code == 200
    assert single.json["data"]["filename"] == "plan.pdf"
    assert "record_id" not in single.json["data"]

    comparison = client.post("/external-api/compare", headers=headers, data={
        "file": [(BytesIO(make_pdf("Plan A")), "a.pdf"),
                 (BytesIO(make_pdf("Plan B")), "b.pdf")]
    })
    assert comparison.status_code == 200
    assert comparison.json["data"]["policy_a"]["filename"] == "a.pdf"
    assert comparison.json["data"]["policy_b"]["filename"] == "b.pdf"
    assert comparison.json["data"]["comparison"]
    assert len(calls) == 3


def test_existing_browser_routes_keep_session_auth_and_api_key_cannot_bypass_ownership(api_key):
    owner = logged_client(app)
    created = owner.post("/api/policy-records", json={"filename": "private.pdf"})
    record_id = created.json["data"]["id"]
    assert owner.get(f"/api/policy-records/{record_id}").status_code == 200
    assert owner.get("/api/health").status_code == 200

    other_session = logged_client(app)
    response = other_session.get(
        f"/api/policy-records/{record_id}",
        headers={"Authorization": f"Bearer {api_key}"})
    assert response.status_code == 404
    assert other_session.get(
        f"/external-api/policy-records/{record_id}",
        headers={"Authorization": f"Bearer {api_key}"}).status_code == 404


def test_external_authentication_does_not_log_credentials(api_key, caplog):
    response = logged_client(app).get(
        "/external-api/health", headers={"Authorization": "Bearer wrong-key"})
    assert response.status_code == 401
    assert api_key not in caplog.text
    assert "wrong-key" not in caplog.text


@pytest.mark.parametrize("method,path", [
    ("get", "/external-api/health"), ("post", "/external-api/pdf/extract"),
    ("post", "/external-api/analyze"), ("post", "/external-api/compare"),
    ("post", "/external-api/ask"), ("post", "/external-api/explain"),
    ("post", "/external-api/report"),
])
def test_x_api_key_protects_all_external_routes(api_key, method, path):
    client = logged_client(app)
    call = getattr(client, method)
    assert call(path).status_code == 401
    assert call(path, headers={"X-API-Key": "wrong"}).status_code == 401
    assert call(path, headers={"X-API-Key": api_key,
                               "Authorization": "Bearer different"}).status_code == 401
    response = call(path, headers={"X-API-Key": api_key})
    assert response.status_code != 401
    assert api_key not in response.get_data(as_text=True) if response.is_json else True


def test_external_question_and_explanation(api_key, monkeypatch):
    from services import gemini_service
    monkeypatch.setattr(gemini_service, "answer_policy_question",
                        lambda pages, question: {"answer": "Covered", "evidence": []})
    monkeypatch.setattr(gemini_service, "explain_term",
                        lambda term: {"explanation": "A payment", "example": "Monthly payment"})
    client = logged_client(app)
    headers = {"X-API-Key": api_key}
    response = client.post("/external-api/ask", headers=headers, data={
        "file": (BytesIO(make_pdf()), "policy.pdf"), "question": "What is covered?"})
    assert response.status_code == 200
    assert response.json["data"]["answer"] == "Covered"
    assert client.post("/external-api/ask", headers=headers).status_code == 400
    response = client.post("/external-api/explain", headers=headers, json={"term": "Premium"})
    assert response.status_code == 200
    assert response.json["data"]["example"]
    assert client.post("/external-api/explain", headers=headers, json={"term": ""}).status_code == 400


@pytest.mark.parametrize("count", [1, 2])
def test_external_report_pdf(api_key, monkeypatch, count):
    monkeypatch.setattr(external_api_routes, "analyze_policy", lambda pages: analysis())
    client = logged_client(app)
    files = [(BytesIO(make_pdf()), f"policy{i}.pdf") for i in range(count)]
    response = client.post("/external-api/report", headers={"X-API-Key": api_key},
                           data={"file": files})
    assert response.status_code == 200
    assert response.mimetype == "application/pdf"
    assert response.data.startswith(b"%PDF-")
    assert "no-store" in response.headers["Cache-Control"]
