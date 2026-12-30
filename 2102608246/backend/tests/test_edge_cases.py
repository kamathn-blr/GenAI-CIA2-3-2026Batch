"""Edge-case, privacy, authorization, AI-grounding, and config tests for SLATE."""
from __future__ import annotations

from unittest.mock import MagicMock, patch

from app.config import BASE_DIR, Settings
from app.core.rate_limit import SlidingWindowRateLimiter
from app.services.ai_service import build_verified_user_context
from app.services.money import from_minor_units, to_minor_units
from app.services.splitting import AllocationInput, calculate_split
from tests.conftest import register_and_auth


def test_odd_rounding_edge_cases_across_currencies():
    # $1.00 split 7 ways => 15+15+14+14+14+14+14 == 100 cents
    r7 = calculate_split(100, "USD", "equal", [AllocationInput(i) for i in range(1, 8)])
    assert sum(a.share_minor for a in r7) == 100
    assert sorted(a.share_minor for a in r7) == [14, 14, 14, 14, 14, 15, 15]

    # $0.01 split 3 ways => 1+0+0 == 1 cent
    r_tiny = calculate_split(1, "USD", "equal", [AllocationInput(1), AllocationInput(2), AllocationInput(3)])
    assert [a.share_minor for a in r_tiny] == [1, 0, 0]
    assert sum(a.share_minor for a in r_tiny) == 1

    # JPY 1000 split 3 ways => 334+333+333 == 1000 yen
    r_jpy = calculate_split(to_minor_units("1000", "JPY"), "JPY", "equal", [AllocationInput(1), AllocationInput(2), AllocationInput(3)])
    assert sum(a.share_minor for a in r_jpy) == 1000
    assert sorted(a.share_minor for a in r_jpy) == [333, 333, 334]

    # KWD 1.000 split 3 ways => 334+333+333 == 1000 fils
    r_kwd = calculate_split(to_minor_units("1.000", "KWD"), "KWD", "equal", [AllocationInput(1), AllocationInput(2), AllocationInput(3)])
    assert sum(a.share_minor for a in r_kwd) == 1000
    assert from_minor_units(r_kwd[0].share_minor, "KWD") == "0.334"


def test_preview_split_and_expense_edit_delete_permissions(client):
    alice = register_and_auth(client, "Alice", "alice_edge@slateapp.org")
    bob = register_and_auth(client, "Bob", "bob_edge@slateapp.org")
    carol = register_and_auth(client, "Carol", "carol_edge@slateapp.org")

    prev = client.post(
        "/api/expenses/preview-split",
        headers=alice["headers"],
        json={
            "amount": "100.00",
            "currency": "USD",
            "split_method": "percentage",
            "allocations": [
                {"user_id": alice["user"]["id"], "value": "50"},
                {"user_id": bob["user"]["id"], "value": "25"},
                {"user_id": carol["user"]["id"], "value": "25"},
            ],
        },
    )
    assert prev.status_code == 200
    assert prev.json()["sum_matches_total"] is True

    grp = client.post(
        "/api/groups",
        headers=alice["headers"],
        json={
            "name": "Flat 7B",
            "category": "Household",
            "default_currency": "USD",
            "member_emails": ["bob_edge@slateapp.org", "carol_edge@slateapp.org"],
        },
    ).json()
    gid = grp["id"]

    for member in (bob, carol):
        invs = client.get("/api/groups/invitations/mine", headers=member["headers"]).json()["invitations"]
        assert client.post(
            f"/api/groups/invitations/by-id/{invs[0]['id']}/accept",
            headers=member["headers"],
        ).status_code == 200

    # Bob creates an expense paid by Bob, split between Bob and Alice
    exp = client.post(
        "/api/expenses",
        headers=bob["headers"],
        json={
            "group_id": gid,
            "title": "WiFi Bill",
            "category": "Utilities",
            "amount": "60.00",
            "currency": "USD",
            "paid_by_id": bob["user"]["id"],
            "split_method": "equal",
            "allocations": [
                {"user_id": alice["user"]["id"]},
                {"user_id": bob["user"]["id"]},
            ],
        },
    ).json()

    # Carol (neither creator, payer, nor admin) MUST NOT delete Bob's expense
    assert client.delete(f"/api/expenses/{exp['id']}", headers=carol["headers"]).status_code == 403

    # Cannot remove Bob while he has an unsettled balance (+$30)
    assert client.delete(f"/api/groups/{gid}/members/{bob['user']['id']}", headers=alice["headers"]).status_code == 409

    # Edit expense amount to $100 -> Bob owed $50, Alice owes $50
    upd = client.put(
        f"/api/expenses/{exp['id']}",
        headers=bob["headers"],
        json={"amount": "100.00"},
    )
    assert upd.status_code == 200
    bals = client.get(f"/api/groups/{gid}/balances", headers=alice["headers"]).json()["ledgers"][0]["member_balances"]
    bob_net = next(b["net_balance_minor"] for b in bals if b["user_id"] == bob["user"]["id"])
    assert bob_net == 5000

    # Delete expense -> balances return to zero -> Bob can now be removed
    assert client.delete(f"/api/expenses/{exp['id']}", headers=bob["headers"]).status_code == 200
    assert client.delete(f"/api/groups/{gid}/members/{bob['user']['id']}", headers=alice["headers"]).status_code == 200


def test_invitation_revocation_and_search_privacy(client):
    alice = register_and_auth(client, "Alice Priv", "alice_priv@slateapp.org")
    bob = register_and_auth(client, "Bob Priv", "bob_priv@slateapp.org")

    grp = client.post(
        "/api/groups",
        headers=alice["headers"],
        json={"name": "Secret Founders Dinner", "category": "Business", "default_currency": "USD"},
    ).json()

    # Global search must never leak Alice's private group to Bob
    bob_search = client.get("/api/search?q=Founders", headers=bob["headers"]).json()
    assert bob_search["groups"] == []

    # Revoked invite cannot be accepted
    inv = client.post(
        f"/api/groups/{grp['id']}/invitations",
        headers=alice["headers"],
        json={"expires_in_hours": 24, "max_uses": 1},
    ).json()
    assert client.delete(f"/api/groups/{grp['id']}/invitations/{inv['id']}", headers=alice["headers"]).status_code == 200
    assert client.post(f"/api/groups/invitations/{inv['token']}/accept", headers=bob["headers"]).status_code == 400


def test_ai_privacy_isolation_and_error_handling(client, test_db):
    alice = register_and_auth(client, "Alice AI", "alice_ai2@slateapp.org")
    bob = register_and_auth(client, "Bob Private", "bob_ai2@slateapp.org")

    client.post(
        "/api/groups",
        headers=alice["headers"],
        json={"name": "Alice Public Trip", "category": "Travel", "default_currency": "USD"},
    )
    client.post(
        "/api/groups",
        headers=bob["headers"],
        json={"name": "Bob Confidential Bonus", "category": "Business", "default_currency": "USD"},
    )

    from app.models.entities import User

    alice_row = test_db.query(User).filter(User.email == "alice_ai2@slateapp.org").first()
    ctx = build_verified_user_context(test_db, alice_row)
    group_names = [g["name"] for g in ctx["groups"]]
    assert "Alice Public Trip" in group_names
    assert "Bob Confidential Bonus" not in group_names

    # Mock successful Gemini SDK call through /api/ai/assistant
    fake_resp = MagicMock()
    fake_resp.text = "You have 1 group (Alice Public Trip) with no expenses yet."
    fake_client = MagicMock()
    fake_client.models.generate_content.return_value = fake_resp

    with patch("app.services.ai_service.get_settings") as mock_settings, patch(
        "google.genai.Client", return_value=fake_client
    ):
        mock_settings.return_value.resolved_gemini_api_key.return_value = "fake-valid-key-for-unit-test"
        mock_settings.return_value.gemini_model = "gemini-3.5-flash-lite"
        mock_settings.return_value.gemini_timeout_seconds = 30.0
        mock_settings.return_value.ai_rate_limit_per_minute = 20

        resp = client.post(
            "/api/ai/assistant",
            headers=alice["headers"],
            json={"question": "List my groups"},
        )
    assert resp.status_code == 200
    assert "Alice Public Trip" in resp.json()["answer"]


def test_rate_limiter_sliding_window():
    limiter = SlidingWindowRateLimiter()
    allowed1, rem1, _ = limiter.check("test:key", limit=2, window_seconds=60)
    allowed2, rem2, _ = limiter.check("test:key", limit=2, window_seconds=60)
    allowed3, rem3, retry = limiter.check("test:key", limit=2, window_seconds=60)
    assert allowed1 is True and rem1 == 1
    assert allowed2 is True and rem2 == 0
    assert allowed3 is False and rem3 == 0 and retry >= 1


def test_sqlite_relative_url_resolves_against_backend_dir():
    s = Settings(database_url="sqlite:///./data/slate.db")
    normalized = s.get_normalized_database_url()
    expected_suffix = (BASE_DIR / "data" / "slate.db").resolve().as_posix()
    assert normalized == f"sqlite:///{expected_suffix}"


def test_expense_date_to_is_inclusive_and_split_method_change_guard(client):
    alice = register_and_auth(client, "Alice Date", "alice_date@slateapp.org")
    grp = client.post(
        "/api/groups",
        headers=alice["headers"],
        json={"name": "Date Test", "category": "Travel", "default_currency": "INR"},
    ).json()

    exp = client.post(
        "/api/expenses",
        headers=alice["headers"],
        json={
            "group_id": grp["id"],
            "title": "Midday Taxi",
            "category": "Transportation",
            "amount": "500.00",
            "currency": "INR",
            "paid_by_id": alice["user"]["id"],
            "split_method": "equal",
            "allocations": [{"user_id": alice["user"]["id"]}],
            "expense_date": "2026-12-20T12:00:00Z",
        },
    ).json()

    # Filtering date_to=2026-12-20 (midnight) MUST include the 12:00:00Z expense
    res = client.get(
        "/api/expenses?date_from=2026-12-20&date_to=2026-12-20",
        headers=alice["headers"],
    )
    assert res.status_code == 200
    assert any(e["id"] == exp["id"] for e in res.json()["expenses"])

    # Switching from equal -> percentage without allocations gives clear 400
    bad = client.put(
        f"/api/expenses/{exp['id']}",
        headers=alice["headers"],
        json={"split_method": "percentage"},
    )
    assert bad.status_code == 400
    assert "explicit allocations" in bad.json()["detail"].lower()
