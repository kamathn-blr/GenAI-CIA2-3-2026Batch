"""Tests for AI Quick Settle parsing (/api/ai/parse-settlement and deterministic fallback)."""
from __future__ import annotations

from unittest.mock import patch

from fastapi.testclient import TestClient

from app.services.ai_service import AiServiceError, parse_settlement_deterministic
from tests.conftest import register_and_auth


def test_parse_settlement_deterministic_directions_and_methods():
    members = [
        {"id": 1, "full_name": "Me User", "username": "meuser", "email": "me@example.com", "email_prefix": "me", "is_unregistered": False},
        {"id": 2, "full_name": "Alex Rao", "username": "alex", "email": "alex.rao@example.com", "email_prefix": "alex.rao", "is_unregistered": True},
        {"id": 3, "full_name": "Sam Lee", "username": "sam", "email": "sam.lee@example.com", "email_prefix": "sam.lee", "is_unregistered": False},
    ]

    r1 = parse_settlement_deterministic("I paid Alex 200 via UPI", current_user_id=1, default_currency="INR", members=members)
    assert r1["from_user_id"] == 1
    assert r1["to_user_id"] == 2
    assert r1["amount"] == "200.00"
    assert r1["payment_method"] == "UPI"
    assert r1["unmatched_names"] == []

    r2 = parse_settlement_deterministic("Alex paid me 500 cash", current_user_id=1, default_currency="INR", members=members)
    assert r2["from_user_id"] == 2
    assert r2["to_user_id"] == 1
    assert r2["amount"] == "500.00"
    assert r2["payment_method"] == "Cash"

    r3 = parse_settlement_deterministic("Received 350 from Sam", current_user_id=1, default_currency="INR", members=members)
    assert r3["from_user_id"] == 3
    assert r3["to_user_id"] == 1
    assert r3["amount"] == "350.00"

    r4 = parse_settlement_deterministic("Paid UnknownPerson 250", current_user_id=1, default_currency="INR", members=members)
    assert r4["from_user_id"] == 1
    assert r4["to_user_id"] is None
    assert "UnknownPerson" in r4["unmatched_names"]

    # Direction regressions: sender with amount before "to/with me" and "Rs." with dot
    r5 = parse_settlement_deterministic("Alex paid 500 cash to me", current_user_id=1, default_currency="INR", members=members)
    assert r5["from_user_id"] == 2
    assert r5["to_user_id"] == 1
    assert r5["amount"] == "500.00"
    assert r5["payment_method"] == "Cash"

    r6 = parse_settlement_deterministic("Alex settled 500 with me", current_user_id=1, default_currency="INR", members=members)
    assert r6["from_user_id"] == 2
    assert r6["to_user_id"] == 1
    assert r6["amount"] == "500.00"

    r7 = parse_settlement_deterministic("Alex paid Rs. 500 to Sam", current_user_id=1, default_currency="INR", members=members)
    assert r7["from_user_id"] == 2
    assert r7["to_user_id"] == 3
    assert r7["amount"] == "500.00"


def test_parse_settlement_endpoint_falls_back_on_gemini_503(client: TestClient):
    owner = register_and_auth(client, "Settle Owner", "settle_owner@slateapp.org", currency="INR")
    grp = client.post(
        "/api/groups",
        headers=owner["headers"],
        json={
            "name": "Quick Settle Group",
            "category": "Travel",
            "default_currency": "INR",
            "member_emails": ["alex.unreg@example.com"],
        },
    ).json()
    gid = grp["id"]
    alex_id = next(m["user_id"] for m in grp["members"] if m["email"] == "alex.unreg@example.com")

    with patch(
        "app.routers.ai.parse_settlement_text_with_ai",
        side_effect=AiServiceError("Gemini busy", status_code=503),
    ):
        resp = client.post(
            "/api/ai/parse-settlement",
            headers=owner["headers"],
            json={"group_id": gid, "text": "Paid alex 200 via UPI"},
        )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["from_user_id"] == owner["user"]["id"]
    assert data["to_user_id"] == alex_id
    assert data["amount"] == "200.00"
    assert data["payment_method"] == "UPI"
    assert data["used_fallback"] is True
