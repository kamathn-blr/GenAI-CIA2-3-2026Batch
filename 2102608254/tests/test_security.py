from conftest import logged_client
from frontend_app import app
from middleware.security import WindowLimiter


def test_browser_mutations_reject_cross_origin():
    client = logged_client(app)
    for headers in ({"Origin": "https://untrusted.example"},
                    {"Origin": "null"}, {"Origin": "http://[invalid"},
                    {"Sec-Fetch-Site": "cross-site"}):
        response = client.post("/api/policy-records", json={"filename": "test.pdf"}, headers=headers)
        assert response.status_code == 403
    response = client.post("/api/policy-records", json={"filename": "test.pdf"},
                           headers={"Origin": "http://localhost"})
    assert response.status_code == 201
    client.delete("/api/policy-records/" + response.json["data"]["id"])


def test_security_headers_and_private_cache():
    response = logged_client(app).get("/api/health")
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert "frame-ancestors 'none'" in response.headers["Content-Security-Policy"]
    assert "no-store" in response.headers["Cache-Control"]


def test_rate_window_and_bounded_storage():
    now = [0]
    limiter = WindowLimiter(limit=2, window=10, capacity=2, clock=lambda: now[0])
    assert limiter.allow("a") and limiter.allow("a")
    assert not limiter.allow("a")
    now[0] = 10
    assert limiter.allow("a")
    limiter.allow("b")
    limiter.allow("c")
    assert len(limiter.entries) == 2


def test_ai_rate_limit_does_not_bypass_auth(monkeypatch):
    monkeypatch.setenv("APP_API_KEY", "test-key")
    limiter = app.extensions["ai_limiter"]
    monkeypatch.setattr(limiter, "limit", 2)
    client = logged_client(app)
    path = "/external-api/explain"
    env = {"REMOTE_ADDR": "127.0.0.12"}
    assert client.post(path, json={}, environ_base=env).status_code == 401
    headers = {"X-API-Key": "test-key"}
    for _ in range(2):
        assert client.post(path, json={}, headers=headers, environ_base=env).status_code == 400
    response = client.post(path, json={}, headers=headers, environ_base=env)
    assert response.status_code == 429
    assert "Retry-After" in response.headers


def test_ai_concurrency_limit_returns_retry_hint_and_releases_slots():
    client = logged_client(app)
    semaphore = app.extensions["ai_semaphore"]
    assert semaphore.acquire(blocking=False)
    assert semaphore.acquire(blocking=False)
    busy = client.post("/api/ask", json={})
    assert busy.status_code == 503
    assert busy.headers["Retry-After"] == "5"
    semaphore.release()
    semaphore.release()

    invalid_request = client.post("/api/ask", json={})
    assert invalid_request.status_code == 400
    assert semaphore.acquire(blocking=False)
    semaphore.release()


def test_browser_ai_limits_are_scoped_to_authenticated_session(monkeypatch):
    limiter = app.extensions["ai_limiter"]
    monkeypatch.setattr(limiter, "limit", 1)
    first = logged_client(app)
    second = logged_client(app)
    assert first.post("/api/ask", json={}).status_code == 400
    assert second.post("/api/ask", json={}).status_code == 400

def test_https_mode_sets_secure_session_cookie(monkeypatch):
    from app import create_app
    monkeypatch.setenv("POLICY_ATLAS_HTTPS", "1")
    secure_app = create_app()
    response = logged_client(secure_app).get("/api/activity", base_url="https://localhost")
    assert "Secure" in response.headers["Set-Cookie"]
    assert "HttpOnly" in response.headers["Set-Cookie"]
    assert "Strict-Transport-Security" in response.headers
