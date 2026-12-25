import pytest

from app import create_app


@pytest.fixture()
def client():
    app = create_app(
        {
            "TESTING": True,
            "CORS_ORIGINS": ["http://localhost:5173", "http://127.0.0.1:5173"],
        }
    )
    return app.test_client()


def test_health_check_returns_json_success(client):
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.is_json
    assert response.get_json() == {"success": True, "data": {"status": "ok"}}


def test_unknown_api_route_returns_consistent_json_error(client):
    response = client.get("/api/does-not-exist")

    assert response.status_code == 404
    assert response.is_json
    body = response.get_json()
    assert body["success"] is False
    assert body["error"]["code"] == "not_found"
    assert body["error"]["message"]


def test_health_check_allows_local_frontend_origin(client):
    response = client.get(
        "/api/health",
        headers={"Origin": "http://localhost:5173"},
    )

    assert response.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"
