"""Tests for optional UPI ID settlement support and AI Receipt Scanner endpoint."""
from __future__ import annotations

import io
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.services.ai_service import AiServiceError
from tests.conftest import register_and_auth


def test_upi_id_validation_and_exposure_in_group_balances(client: TestClient):
    alice = register_and_auth(client, "Alice UPI", "alice_upi@slateapp.org", currency="INR", country="IN")
    bob = register_and_auth(client, "Bob UPI", "bob_upi@slateapp.org", currency="INR", country="IN")

    # Reject invalid UPI format
    bad = client.put("/api/users/me", headers=alice["headers"], json={"upi_id": "not-a-valid-upi"})
    assert bad.status_code == 400

    # Save valid UPI ID on Alice (creditor)
    ok = client.put("/api/users/me", headers=alice["headers"], json={"upi_id": "Alice.Pay@okaxis"})
    assert ok.status_code == 200
    assert ok.json()["upi_id"] == "alice.pay@okaxis"

    # Confirm /me returns saved upi_id
    me = client.get("/api/users/me", headers=alice["headers"])
    assert me.status_code == 200
    assert me.json()["upi_id"] == "alice.pay@okaxis"

    # Create group, invite & accept Bob
    grp = client.post(
        "/api/groups",
        headers=alice["headers"],
        json={"name": "Goa UPI Trip", "category": "Travel", "default_currency": "INR"},
    )
    assert grp.status_code == 201
    gid = grp.json()["id"]

    inv = client.post(
        f"/api/groups/{gid}/invitations",
        headers=alice["headers"],
        json={"invited_email": bob["user"]["email"]},
    )
    assert inv.status_code == 201
    inv_id = inv.json()["id"]
    acc = client.post(f"/api/groups/invitations/by-id/{inv_id}/accept", headers=bob["headers"])
    assert acc.status_code == 200

    # Alice pays ₹1000 equal split -> Bob owes Alice ₹500
    exp = client.post(
        "/api/expenses",
        headers=alice["headers"],
        json={
            "group_id": gid,
            "title": "Beach Shack Dinner",
            "category": "Restaurants",
            "amount": "1000.00",
            "currency": "INR",
            "split_method": "equal",
            "paid_by_id": alice["user"]["id"],
            "expense_date": "2026-12-21T12:00:00Z",
            "allocations": [
                {"user_id": alice["user"]["id"]},
                {"user_id": bob["user"]["id"]},
            ],
        },
    )
    assert exp.status_code == 201

    # Check Bob's simplified settlement includes Alice's saved UPI ID
    bal = client.get(f"/api/groups/{gid}/balances", headers=bob["headers"])
    assert bal.status_code == 200
    inr_ledger = next(l for l in bal.json()["ledgers"] if l["currency"] == "INR")
    assert len(inr_ledger["simplified_settlements"]) == 1
    tr = inr_ledger["simplified_settlements"][0]
    assert tr["from_user_id"] == bob["user"]["id"]
    assert tr["to_user_id"] == alice["user"]["id"]
    assert tr["amount"] == "500.00"
    assert tr["to_user"]["upi_id"] == "alice.pay@okaxis"

    # Allow clearing UPI ID
    cleared = client.put("/api/users/me", headers=alice["headers"], json={"upi_id": ""})
    assert cleared.status_code == 200
    assert cleared.json()["upi_id"] is None


def test_receipt_scanner_validation_and_mocked_vision_parse(client: TestClient):
    user = register_and_auth(client, "Scanner User", "scanner@slateapp.org", currency="INR", country="IN")

    # Unauthenticated rejected
    unauth = client.post(
        "/api/ai/scan-receipt",
        files={"file": ("bill.jpg", io.BytesIO(b"fakejpeg"), "image/jpeg")},
    )
    assert unauth.status_code == 401

    # Invalid file type rejected
    bad_type = client.post(
        "/api/ai/scan-receipt",
        headers=user["headers"],
        files={"file": ("notes.txt", io.BytesIO(b"hello"), "text/plain")},
    )
    assert bad_type.status_code == 400

    # Mocked valid Gemini Vision extraction
    mock_payload = {
        "merchant": "Cafe Blossom",
        "date": "2026-12-20",
        "currency": "INR",
        "category": "Restaurants",
        "total": "1050.00",
        "tax_or_tip": "50.00",
        "items": [
            {"id": "item_1", "name": "Paneer Tikka", "quantity": 1, "amount": 400.0},
            {"id": "item_2", "name": "Pasta Alfredo", "quantity": 2, "amount": 600.0},
        ],
        "confidence": "high",
        "notes": "GST 5% included",
        "model": "gemini-3.5-flash-lite",
    }
    with patch("app.routers.ai.scan_receipt_with_ai", return_value=mock_payload):
        res = client.post(
            "/api/ai/scan-receipt",
            headers=user["headers"],
            files={"file": ("receipt.png", io.BytesIO(b"\x89PNG\r\n\x1a\nfake"), "image/png")},
        )
    assert res.status_code == 200
    data = res.json()
    assert data["merchant"] == "Cafe Blossom"
    assert data["total"] == "1050.00"
    assert len(data["items"]) == 2

    # Non-receipt error propagates cleanly as 400
    with patch(
        "app.routers.ai.scan_receipt_with_ai",
        side_effect=AiServiceError("Not a receipt image.", status_code=400),
    ):
        non_receipt = client.post(
            "/api/ai/scan-receipt",
            headers=user["headers"],
            files={"file": ("cat.jpg", io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01fake"), "image/jpeg")},
        )
    assert non_receipt.status_code == 400
