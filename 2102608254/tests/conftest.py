import itertools
import os

os.environ["POLICY_ATLAS_SECRET_KEY"] = "test-session-signing-secret-which-is-not-for-production-987654321"
os.environ["POLICY_ATLAS_OPERATOR_PASSWORD"] = "test-local-operator-password-2026"

_addresses = itertools.count(2)


def logged_client(flask_app):
    client = flask_app.test_client()
    address = f"127.0.0.{next(_addresses)}"
    response = client.post("/api/auth/login", json={
        "password": os.environ["POLICY_ATLAS_OPERATOR_PASSWORD"]
    }, environ_base={"REMOTE_ADDR": address})
    assert response.status_code == 200
    return client
