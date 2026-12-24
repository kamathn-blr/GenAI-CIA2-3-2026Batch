from conftest import logged_client

from app import create_app


def test_private_browser_routes_require_login_and_workspace_redirects():
    client = create_app().test_client()
    assert client.get("/").status_code == 200
    assert client.get("/workspace/upload").status_code == 302
    assert client.get("/api/policy-records").status_code == 401
    assert client.post("/api/policy-records", json={"filename": "private.pdf"}).status_code == 401


def test_login_rotates_session_and_logout_removes_browser_access():
    app = create_app()
    client = app.test_client()
    assert client.post("/api/auth/login", json={"password": "wrong"}).status_code == 401
    assert client.post("/api/auth/login", json={"password": "test-local-operator-password-2026"}).status_code == 200
    created = client.post("/api/policy-records", json={"filename": "private.pdf"})
    assert created.status_code == 201
    record_id = created.json["data"]["id"]

    other = logged_client(app)
    assert other.get(f"/api/policy-records/{record_id}").status_code == 404
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get(f"/api/policy-records/{record_id}").status_code == 401


def test_auth_configuration_fails_closed(monkeypatch):
    monkeypatch.delenv("POLICY_ATLAS_SECRET_KEY", raising=False)
    monkeypatch.delenv("POLICY_ATLAS_OPERATOR_PASSWORD", raising=False)
    app = create_app()
    client = app.test_client()
    assert client.get("/api/policy-records").status_code == 503
    assert client.post("/api/auth/login", json={"password": "anything"}).status_code == 503


def test_external_api_rejects_non_loopback_clients(monkeypatch):
    key = "test-external-api-key-for-auth-check"
    monkeypatch.setenv("APP_API_KEY", key)
    response = create_app().test_client().get(
        "/external-api/health",
        headers={"X-API-Key": key},
        environ_base={"REMOTE_ADDR": "192.0.2.1"})
    assert response.status_code == 403
