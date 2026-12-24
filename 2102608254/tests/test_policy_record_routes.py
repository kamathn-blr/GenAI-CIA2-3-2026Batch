from conftest import logged_client
from app import create_app


def test_create_retrieve_and_delete_policy_record():
    client = logged_client(create_app())
    created = client.post("/api/policy-records", json={"name": "Sample", "pages": 3})
    assert created.status_code == 201
    assert created.json["success"]
    record_id = created.json["data"]["id"]
    assert len(record_id) >= 32

    retrieved = client.get(f"/api/policy-records/{record_id}")
    assert retrieved.status_code == 200
    assert retrieved.json["data"]["record"] == {"name": "Sample", "pages": 3}

    deleted = client.delete(f"/api/policy-records/{record_id}")
    assert deleted.status_code == 200
    assert client.get(f"/api/policy-records/{record_id}").status_code == 404


def test_other_browser_session_cannot_retrieve_or_delete_record():
    app = create_app()
    owner = logged_client(app)
    other = logged_client(app)
    created = owner.post("/api/policy-records", json={"sensitive": "policy content"})
    record_id = created.json["data"]["id"]
    assert other.get(f"/api/policy-records/{record_id}").status_code == 404
    assert other.delete(f"/api/policy-records/{record_id}").status_code == 404
    assert owner.get(f"/api/policy-records/{record_id}").status_code == 200


def test_invalid_and_oversized_record_requests():
    client = logged_client(create_app())
    response = client.post("/api/policy-records", data="[]", content_type="application/json")
    assert response.status_code == 400
    response = client.post("/api/policy-records", data=b" " * (2 * 1024 * 1024 + 1),
                           content_type="application/json")
    assert response.status_code == 413
