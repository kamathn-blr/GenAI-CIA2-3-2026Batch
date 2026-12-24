from conftest import logged_client
from app import create_app


def test_home():
    client = logged_client(create_app())
    response = client.get("/")
    assert response.status_code == 200
    assert b"Insurance Policy" in response.data


def test_health():
    response = logged_client(create_app()).get("/api/health")
    assert response.status_code == 200
    assert response.json["data"]["status"] == "ok"
