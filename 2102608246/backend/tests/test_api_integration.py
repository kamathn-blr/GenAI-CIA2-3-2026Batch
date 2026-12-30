"""Integration tests for auth, users, groups, expenses, isolation, settlements, currency, API keys, and AI."""
from __future__ import annotations

from unittest.mock import patch

from app.services.currency import ExchangeRateUnavailableError
from tests.conftest import register_and_auth


def test_auth_lifecycle_and_password_change(client):
    alice = register_and_auth(client, "Alice Tan", "alice@slateapp.org", currency="SGD", country="SG")
    # Duplicate email blocked
    dup = client.post(
        "/api/auth/register",
        json={
            "full_name": "Alice Dup",
            "email": "alice@slateapp.org",
            "password": "StrongPassword123!",
            "confirm_password": "StrongPassword123!",
            "country": "SG",
            "preferred_currency": "SGD",
        },
    )
    assert dup.status_code == 409

    # Profile fetch & update
    me = client.get("/api/users/me", headers=alice["headers"])
    assert me.status_code == 200
    assert me.json()["preferred_currency"] == "SGD"

    upd = client.put(
        "/api/users/me",
        headers=alice["headers"],
        json={"full_name": "Alice Tan-Lim", "preferences": {"timezone": "Asia/Singapore"}},
    )
    assert upd.status_code == 200
    assert upd.json()["preferences"]["timezone"] == "Asia/Singapore"

    # Password change rotates token version, invalidating old JWT
    ch = client.post(
        "/api/auth/change-password",
        headers=alice["headers"],
        json={
            "current_password": "StrongPassword123!",
            "new_password": "NewStrongPassword456!",
            "confirm_password": "NewStrongPassword456!",
        },
    )
    assert ch.status_code == 200
    new_headers = {"Authorization": f"Bearer {ch.json()['access_token']}"}
    assert client.get("/api/users/me", headers=alice["headers"]).status_code == 401
    assert client.get("/api/users/me", headers=new_headers).status_code == 200

    # Logout invalidates active token
    assert client.post("/api/auth/logout", headers=new_headers).status_code == 200
    assert client.get("/api/users/me", headers=new_headers).status_code == 401


def test_groups_expenses_multi_currency_and_isolation(client):
    alice = register_and_auth(client, "Alice", "alice@tripapp.org", currency="USD")
    bob = register_and_auth(client, "Bob", "bob@tripapp.org", currency="EUR")
    charlie = register_and_auth(client, "Charlie", "charlie@tripapp.org", currency="JPY")
    eve = register_and_auth(client, "Eve Outsider", "eve@outsider.org", currency="GBP")

    grp_resp = client.post(
        "/api/groups",
        headers=alice["headers"],
        json={
            "name": "Tokyo & Paris Trip",
            "category": "Travel",
            "default_currency": "USD",
            "member_emails": ["bob@tripapp.org", "charlie@tripapp.org"],
        },
    )
    assert grp_resp.status_code == 201
    gid = grp_resp.json()["id"]

    # Bob and Charlie MUST NOT be added automatically before approving the invitation
    assert client.get(f"/api/groups/{gid}", headers=bob["headers"]).status_code == 403
    assert client.get(f"/api/groups/{gid}", headers=charlie["headers"]).status_code == 403

    bob_invs = client.get("/api/groups/invitations/mine", headers=bob["headers"]).json()["invitations"]
    assert len(bob_invs) == 1
    assert client.post(f"/api/groups/invitations/by-id/{bob_invs[0]['id']}/accept", headers=bob["headers"]).status_code == 200

    charlie_invs = client.get("/api/groups/invitations/mine", headers=charlie["headers"]).json()["invitations"]
    assert len(charlie_invs) == 1
    assert client.post(f"/api/groups/invitations/by-id/{charlie_invs[0]['id']}/accept", headers=charlie["headers"]).status_code == 200

    # Outsider Eve MUST be denied access
    assert client.get(f"/api/groups/{gid}", headers=eve["headers"]).status_code == 403
    assert client.get(f"/api/groups/{gid}/balances", headers=eve["headers"]).status_code == 403

    # Add USD equal split expense: $120 paid by Alice among 3 => each $40
    exp1 = client.post(
        "/api/expenses",
        headers=alice["headers"],
        json={
            "group_id": gid,
            "title": "Airport Shuttle",
            "category": "Transportation",
            "amount": "120.00",
            "currency": "USD",
            "paid_by_id": alice["user"]["id"],
            "split_method": "equal",
            "allocations": [
                {"user_id": alice["user"]["id"]},
                {"user_id": bob["user"]["id"]},
                {"user_id": charlie["user"]["id"]},
            ],
        },
    )
    assert exp1.status_code == 201, exp1.text

    # Add JPY expense while simulating FX API outage -> must NOT invent rates, preserves JPY!
    with patch("app.routers.expenses.get_pair_rate", side_effect=ExchangeRateUnavailableError("Offline")):
        exp2 = client.post(
            "/api/expenses",
            headers=bob["headers"],
            json={
                "group_id": gid,
                "title": "Ramen Dinner",
                "category": "Restaurants",
                "amount": "6000",
                "currency": "JPY",
                "paid_by_id": bob["user"]["id"],
                "split_method": "shares",
                "allocations": [
                    {"user_id": alice["user"]["id"], "value": "1"},
                    {"user_id": bob["user"]["id"], "value": "1"},
                    {"user_id": charlie["user"]["id"], "value": "1"},
                ],
                "convert_to_group_currency": True,
            },
        )
    assert exp2.status_code == 201, exp2.text
    exp2_data = exp2.json()
    assert exp2_data["currency"] == "JPY"
    assert exp2_data["converted_amount"] is None
    assert exp2_data["exchange_rate_used"] is None
    assert "warning" in exp2_data

    # Verify balances are kept cleanly SEPARATED by currency (USD and JPY)
    bal_resp = client.get(f"/api/groups/{gid}/balances", headers=alice["headers"])
    assert bal_resp.status_code == 200
    ledgers = {l["currency"]: l for l in bal_resp.json()["ledgers"]}
    assert set(ledgers.keys()) == {"USD", "JPY"}
    assert ledgers["USD"]["explanation"]["reconciles_to_zero"] is True
    assert ledgers["JPY"]["explanation"]["reconciles_to_zero"] is True

    # Settlement lifecycle + duplicate pending guard
    stl_payload = {
        "from_user_id": bob["user"]["id"],
        "to_user_id": alice["user"]["id"],
        "amount": "40.00",
        "currency": "USD",
        "mark_completed": False,
    }
    s1 = client.post(f"/api/groups/{gid}/settlements", headers=bob["headers"], json=stl_payload)
    assert s1.status_code == 201
    sid = s1.json()["id"]

    # Duplicate pending settlement must be rejected
    s_dup = client.post(f"/api/groups/{gid}/settlements", headers=bob["headers"], json=stl_payload)
    assert s_dup.status_code == 409

    # Completing updates balances
    comp = client.post(f"/api/settlements/{sid}/complete", headers=alice["headers"], json={"note": "Received"})
    assert comp.status_code == 200
    assert comp.json()["status"] == "completed"
    assert len(comp.json()["audit_records"]) == 2

    bal_after = client.get(f"/api/groups/{gid}/balances", headers=alice["headers"]).json()
    usd_after = next(l for l in bal_after["ledgers"] if l["currency"] == "USD")
    bob_bal = next(b for b in usd_after["member_balances"] if b["user_id"] == bob["user"]["id"])
    assert bob_bal["net_balance_minor"] == 0


def test_api_key_auth_scopes_and_revocation(client):
    alice = register_and_auth(client, "Alice Dev", "dev@slateapp.org")

    # Create read-only API key
    key_resp = client.post(
        "/api/api-keys",
        headers=alice["headers"],
        json={"name": "Readonly Integration", "scopes": ["read"], "expires_in_days": 30},
    )
    assert key_resp.status_code == 201
    secret = key_resp.json()["secret_key"]
    key_id = key_resp.json()["id"]
    assert secret.startswith("sl_live_")

    # Listing keys never leaks secret_key
    list_keys = client.get("/api/api-keys", headers=alice["headers"]).json()["api_keys"]
    assert "secret_key" not in list_keys[0]

    # Can read groups with X-API-Key
    ok = client.get("/api/groups", headers={"X-API-Key": secret})
    assert ok.status_code == 200

    # Cannot write with read-only API key
    denied = client.post(
        "/api/groups",
        headers={"X-API-Key": secret},
        json={"name": "Blocked Group", "category": "Other", "default_currency": "USD"},
    )
    assert denied.status_code == 403

    # Cannot manage API keys using an API key (JWT only)
    assert client.get("/api/api-keys", headers={"X-API-Key": secret}).status_code == 403

    # Revoke and confirm immediate denial
    assert client.delete(f"/api/api-keys/{key_id}", headers=alice["headers"]).status_code == 200
    assert client.get("/api/groups", headers={"X-API-Key": secret}).status_code == 401


def test_ai_unconfigured_graceful_response(client):
    alice = register_and_auth(client, "Alice AI", "ai@slateapp.org")
    with patch("app.services.ai_service.get_settings") as mock_settings:
        mock_settings.return_value.resolved_gemini_api_key.return_value = ""
        mock_settings.return_value.gemini_model = "gemini-3.5-flash-lite"
        resp = client.post(
            "/api/ai/assistant",
            headers=alice["headers"],
            json={"question": "Who owes me money?"},
        )
    assert resp.status_code == 503
    assert "GEMINI_API_KEY" in resp.json()["detail"]


def test_invitation_link_flow(client):
    owner = register_and_auth(client, "Owner", "owner@invapp.org")
    joiner = register_and_auth(client, "Joiner", "joiner@invapp.org")

    grp = client.post(
        "/api/groups",
        headers=owner["headers"],
        json={"name": "Housemates", "category": "Household", "default_currency": "USD"},
    ).json()

    inv = client.post(
        f"/api/groups/{grp['id']}/invitations",
        headers=owner["headers"],
        json={"expires_in_hours": 48, "max_uses": 5},
    )
    assert inv.status_code == 201
    token = inv.json()["token"]

    # Previewing the invite token must NOT auto-join the user
    prev = client.get(f"/api/groups/invitations/token/{token}", headers=joiner["headers"])
    assert prev.status_code == 200
    assert prev.json()["already_member"] is False
    assert client.get(f"/api/groups/{grp['id']}", headers=joiner["headers"]).status_code == 403

    acc = client.post(f"/api/groups/invitations/{token}/accept", headers=joiner["headers"])
    assert acc.status_code == 200
    assert client.get(f"/api/groups/{grp['id']}", headers=joiner["headers"]).status_code == 200


def test_email_invitation_requires_explicit_approval_and_decline(client):
    owner = register_and_auth(client, "Owner", "owner_app@slateapp.org")
    bob = register_and_auth(client, "Bob", "bob_app@slateapp.org")
    eve = register_and_auth(client, "Eve", "eve_app@slateapp.org")

    grp = client.post(
        "/api/groups",
        headers=owner["headers"],
        json={"name": "Consent Group", "category": "Household", "default_currency": "INR"},
    ).json()
    gid = grp["id"]

    # Invite Bob via member invite endpoint -> Bob is NOT added directly
    inv_resp = client.post(
        f"/api/groups/{gid}/members",
        headers=owner["headers"],
        json={"email": "bob_app@slateapp.org", "role": "member"},
    )
    assert inv_resp.status_code == 201
    assert client.get(f"/api/groups/{gid}", headers=bob["headers"]).status_code == 403

    # Duplicate pending invite blocked
    dup_resp = client.post(
        f"/api/groups/{gid}/members",
        headers=owner["headers"],
        json={"email": "bob_app@slateapp.org", "role": "member"},
    )
    assert dup_resp.status_code == 409

    bob_invs = client.get("/api/groups/invitations/mine", headers=bob["headers"]).json()["invitations"]
    assert len(bob_invs) == 1
    inv_id = bob_invs[0]["id"]

    # Eve cannot accept or decline Bob's invitation
    assert client.post(f"/api/groups/invitations/by-id/{inv_id}/accept", headers=eve["headers"]).status_code == 403
    assert client.post(f"/api/groups/invitations/by-id/{inv_id}/decline", headers=eve["headers"]).status_code == 403

    # Bob declines -> still NOT a member and pending list cleared
    dec = client.post(f"/api/groups/invitations/by-id/{inv_id}/decline", headers=bob["headers"])
    assert dec.status_code == 200
    assert client.get(f"/api/groups/{gid}", headers=bob["headers"]).status_code == 403
    assert client.get("/api/groups/invitations/mine", headers=bob["headers"]).json()["invitations"] == []

    # Owner invites Bob again -> Bob accepts -> now Bob is a member
    assert client.post(
        f"/api/groups/{gid}/members",
        headers=owner["headers"],
        json={"email": "bob_app@slateapp.org", "role": "member"},
    ).status_code == 201
    inv_id2 = client.get("/api/groups/invitations/mine", headers=bob["headers"]).json()["invitations"][0]["id"]
    assert client.post(f"/api/groups/invitations/by-id/{inv_id2}/accept", headers=bob["headers"]).status_code == 200
    assert client.get(f"/api/groups/{gid}", headers=bob["headers"]).status_code == 200


def test_currency_endpoint_offline_never_invents_rates(client):
    with patch(
        "app.routers.currencies.get_exchange_rates",
        side_effect=ExchangeRateUnavailableError("Provider unreachable"),
    ):
        resp = client.get("/api/currencies/rates?base=USD")
    assert resp.status_code == 503
    assert "rates" not in resp.json()
