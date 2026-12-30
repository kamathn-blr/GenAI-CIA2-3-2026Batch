"""Tests for Google OAuth sign-in verification, account linking, and categorized user data export."""
from __future__ import annotations

from unittest.mock import patch

from tests.conftest import register_and_auth


def test_auth_providers_endpoint(client):
    with patch("app.routers.auth.get_settings") as mock_settings:
        mock_settings.return_value.google_client_id = ""
        res = client.get("/api/auth/providers")
    assert res.status_code == 200
    assert res.json()["email_password_enabled"] is True
    assert res.json()["google_enabled"] is False

    with patch("app.routers.auth.get_settings") as mock_settings:
        mock_settings.return_value.google_client_id = "12345-test.apps.googleusercontent.com"
        res2 = client.get("/api/auth/providers")
    assert res2.status_code == 200
    assert res2.json()["google_enabled"] is True
    assert res2.json()["google_client_id"] == "12345-test.apps.googleusercontent.com"


def test_google_login_unconfigured_returns_503(client):
    with patch("app.routers.auth.get_settings") as mock_settings:
        mock_settings.return_value.google_client_id = ""
        resp = client.post("/api/auth/google", json={"credential": "x" * 40})
    assert resp.status_code == 503
    assert "GOOGLE_CLIENT_ID" in resp.json()["detail"]


def test_google_login_creates_verified_user_and_rejects_unverified_or_bad_token(client):
    fake_idinfo = {
        "iss": "https://accounts.google.com",
        "sub": "google-sub-999001",
        "email": "priya.google@slateapp.org",
        "email_verified": True,
        "name": "Priya Google",
        "picture": "https://lh3.googleusercontent.com/example.png",
    }

    with patch("app.routers.auth.get_settings") as mock_settings, patch(
        "google.oauth2.id_token.verify_oauth2_token", return_value=fake_idinfo
    ):
        mock_settings.return_value.google_client_id = "12345-test.apps.googleusercontent.com"
        resp = client.post(
            "/api/auth/google",
            json={
                "credential": "valid.mock.google.id.token",
                "country": "IN",
                "preferred_currency": "INR",
                "timezone": "Asia/Kolkata",
            },
        )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["user"]["auth_provider"] == "google"
    assert data["user"]["email_verified"] is True
    assert data["user"]["preferred_currency"] == "INR"
    headers = {"Authorization": f"Bearer {data['access_token']}"}

    # Second login reuses same account via google_sub
    with patch("app.routers.auth.get_settings") as mock_settings, patch(
        "google.oauth2.id_token.verify_oauth2_token", return_value=fake_idinfo
    ):
        mock_settings.return_value.google_client_id = "12345-test.apps.googleusercontent.com"
        resp2 = client.post("/api/auth/google", json={"credential": "valid.mock.google.id.token"})
    assert resp2.status_code == 200
    assert resp2.json()["user"]["id"] == data["user"]["id"]

    # Google-only user gets clear message when attempting password change
    ch = client.post(
        "/api/auth/change-password",
        headers=headers,
        json={
            "current_password": "OldPassword123!",
            "new_password": "NewPassword456!",
            "confirm_password": "NewPassword456!",
        },
    )
    assert ch.status_code == 400
    assert "google" in ch.json()["detail"].lower()

    # Unverified Google email rejected
    unverified = dict(fake_idinfo, sub="google-sub-unv", email="unv@slateapp.org", email_verified=False)
    with patch("app.routers.auth.get_settings") as mock_settings, patch(
        "google.oauth2.id_token.verify_oauth2_token", return_value=unverified
    ):
        mock_settings.return_value.google_client_id = "12345-test.apps.googleusercontent.com"
        bad_unv = client.post("/api/auth/google", json={"credential": "unverified.mock.token"})
    assert bad_unv.status_code == 403

    # Cryptographically invalid token rejected
    with patch("app.routers.auth.get_settings") as mock_settings, patch(
        "google.oauth2.id_token.verify_oauth2_token", side_effect=ValueError("Invalid signature")
    ):
        mock_settings.return_value.google_client_id = "12345-test.apps.googleusercontent.com"
        bad_tok = client.post("/api/auth/google", json={"credential": "forged.invalid.token"})
    assert bad_tok.status_code == 401

    # OAuth2 access_token flow (used by custom modern Continue with Google button)
    with patch("app.routers.auth.get_settings") as mock_settings, patch(
        "app.routers.auth._verify_google_access_token",
        return_value={
            "iss": "https://accounts.google.com",
            "sub": "google-oauth-sub-777",
            "email": "oauth.user@slateapp.org",
            "email_verified": True,
            "name": "OAuth User",
            "picture": None,
        },
    ):
        mock_settings.return_value.google_client_id = "12345-test.apps.googleusercontent.com"
        ok_at = client.post("/api/auth/google", json={"access_token": "ya29.mock_access_token_xyz"})
    assert ok_at.status_code == 200
    assert ok_at.json()["user"]["auth_provider"] == "google"
    assert ok_at.json()["user"]["username"] is not None


def test_user_data_export_is_categorized_and_isolated(client):
    alice = register_and_auth(client, "Alice Export", "alice_exp@slateapp.org", currency="INR")
    bob = register_and_auth(client, "Bob Private", "bob_exp@slateapp.org", currency="USD")

    grp_a = client.post(
        "/api/groups",
        headers=alice["headers"],
        json={"name": "Alice Home", "category": "Household", "default_currency": "INR"},
    ).json()
    client.post(
        "/api/groups",
        headers=bob["headers"],
        json={"name": "Bob Secret", "category": "Business", "default_currency": "USD"},
    )
    client.post(
        "/api/expenses",
        headers=alice["headers"],
        json={
            "group_id": grp_a["id"],
            "title": "Electricity",
            "category": "Utilities",
            "amount": "1500.00",
            "currency": "INR",
            "paid_by_id": alice["user"]["id"],
            "split_method": "equal",
            "allocations": [{"user_id": alice["user"]["id"]}],
        },
    )

    exp = client.get("/api/users/me/export", headers=alice["headers"])
    assert exp.status_code == 200
    payload = exp.json()
    assert "password_hash" not in str(payload)
    assert [g["name"] for g in payload["groups"]] == ["Alice Home"]
    assert payload["expenses"][0]["category"] == "Utilities"
    assert payload["expenses"][0]["amount"] == "1500.00"
