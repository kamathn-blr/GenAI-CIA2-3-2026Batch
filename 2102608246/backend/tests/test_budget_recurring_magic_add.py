"""Tests for personal monthly budget, recurring bills engine, and Magic Add AI endpoint."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.models.entities import Expense
from tests.conftest import register_and_auth


def test_monthly_budget_save_and_clear(client: TestClient):
    user = register_and_auth(client, "Budget User", "budget@slateapp.org", currency="INR", country="IN")

    res = client.put(
        "/api/users/me",
        headers=user["headers"],
        json={"preferences": {"monthly_budget_minor": 1500000}},  # ₹15,000.00
    )
    assert res.status_code == 200
    assert res.json()["preferences"]["monthly_budget_minor"] == 1500000

    me = client.get("/api/users/me", headers=user["headers"])
    assert me.status_code == 200
    assert me.json()["preferences"]["monthly_budget_minor"] == 1500000

    # Clearing via 0 resets to None
    cleared = client.put(
        "/api/users/me",
        headers=user["headers"],
        json={"preferences": {"monthly_budget_minor": 0}},
    )
    assert cleared.status_code == 200
    assert cleared.json()["preferences"]["monthly_budget_minor"] is None


def test_recurring_bill_materializes_when_due(client: TestClient):
    alice = register_and_auth(client, "Alice Rent", "alice_rent@slateapp.org", currency="INR", country="IN")
    grp = client.post(
        "/api/groups",
        headers=alice["headers"],
        json={"name": "Flat 402", "category": "Household", "default_currency": "INR"},
    )
    assert grp.status_code == 201
    gid = grp.json()["id"]

    # Create a monthly recurring expense dated 35 days ago so its next occurrence is due
    past_date = (datetime.now(timezone.utc) - timedelta(days=35)).strftime("%Y-%m-%dT12:00:00Z")
    exp = client.post(
        "/api/expenses",
        headers=alice["headers"],
        json={
            "group_id": gid,
            "title": "Wi-Fi Bill",
            "category": "Utilities",
            "amount": "999.00",
            "currency": "INR",
            "paid_by_id": alice["user"]["id"],
            "split_method": "equal",
            "expense_date": past_date,
            "recurrence_frequency": "monthly",
            "allocations": [{"user_id": alice["user"]["id"]}],
        },
    )
    assert exp.status_code == 201
    assert exp.json()["recurrence_frequency"] == "monthly"
    assert exp.json()["next_recurrence_date"] is not None

    # Listing expenses should automatically materialize the due recurring copy
    listed = client.get(f"/api/expenses?group_id={gid}", headers=alice["headers"])
    assert listed.status_code == 200
    assert listed.json()["total"] == 2
    titles = [e["title"] for e in listed.json()["expenses"]]
    assert titles.count("Wi-Fi Bill") == 2


def test_magic_add_parse_expense_auth_and_mocked_parse(client: TestClient):
    alice = register_and_auth(client, "Alice Magic", "alice_magic@slateapp.org", currency="INR", country="IN")
    stranger = register_and_auth(client, "Stranger", "stranger_magic@slateapp.org", currency="INR", country="IN")

    grp = client.post(
        "/api/groups",
        headers=alice["headers"],
        json={"name": "Weekend Crew", "category": "Travel", "default_currency": "INR"},
    )
    gid = grp.json()["id"]

    # Unauthenticated blocked
    assert (
        client.post("/api/ai/parse-expense", json={"group_id": gid, "text": "Dinner 1200"}).status_code
        == 401
    )
    # Non-member blocked
    assert (
        client.post(
            "/api/ai/parse-expense",
            headers=stranger["headers"],
            json={"group_id": gid, "text": "Dinner 1200"},
        ).status_code
        == 403
    )

    mocked = {
        "title": "Dinner",
        "amount": "1800.00",
        "currency": "INR",
        "category": "Restaurants",
        "date": "2026-12-21",
        "paid_by_id": alice["user"]["id"],
        "participant_ids": [alice["user"]["id"]],
        "split_method": "equal",
        "notes": None,
        "model": "gemini-3.5-flash-lite",
    }
    with patch("app.routers.ai.parse_expense_text_with_ai", return_value=mocked):
        res = client.post(
            "/api/ai/parse-expense",
            headers=alice["headers"],
            json={"group_id": gid, "text": "Dinner 1800 paid by me"},
        )
    assert res.status_code == 200
    assert res.json()["title"] == "Dinner"
    assert res.json()["amount"] == "1800.00"
