"""Regression tests covering bugs fixed during full project audit."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import io

from fastapi.testclient import TestClient

from app.core.rate_limit import SlidingWindowRateLimiter
from app.main import _get_client_ip
from app.models.entities import ApiKey, Invitation, User
from app.services.ai_service import (
    _format_currency_amount,
    _generate_content_with_retry,
    _safe_int_id,
    _translate_gemini_error,
    build_verified_user_context,
)
from tests.conftest import register_and_auth


def test_expired_api_key_reports_inactive_and_expired(client: TestClient, test_db):
    user = register_and_auth(client, "Key Expiry User", "keyexp@slateapp.org")
    created = client.post(
        "/api/api-keys",
        headers=user["headers"],
        json={"name": "Short Key", "scopes": ["read"], "expires_in_days": 1},
    )
    assert created.status_code == 201
    key_id = created.json()["id"]

    row = test_db.query(ApiKey).filter(ApiKey.id == key_id).first()
    row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
    test_db.commit()

    listed = client.get("/api/api-keys", headers=user["headers"]).json()["api_keys"]
    item = next(k for k in listed if k["id"] == key_id)
    assert item["is_expired"] is True
    assert item["is_active"] is False


def test_ai_helpers_handle_currency_precision_and_reject_bool_ids():
    assert _format_currency_amount(1500.4, "JPY") == "1500"
    assert _format_currency_amount("123.4", "INR") == "123.40"
    assert _format_currency_amount("1.5", "KWD") == "1.500"
    assert _format_currency_amount("bad", "USD") == "0.00"

    assert _safe_int_id(True) is None
    assert _safe_int_id(False) is None
    assert _safe_int_id(42) == 42
    assert _safe_int_id(7.0) == 7
    assert _safe_int_id(7.5) is None


def test_switch_percentage_to_exact_without_allocations_rejected(client: TestClient):
    alice = register_and_auth(client, "Switch Alice", "switch_a@slateapp.org")
    bob = register_and_auth(client, "Switch Bob", "switch_b@slateapp.org")

    grp = client.post(
        "/api/groups",
        headers=alice["headers"],
        json={
            "name": "Switch Group",
            "category": "Travel",
            "default_currency": "USD",
            "member_emails": ["switch_b@slateapp.org"],
        },
    ).json()
    gid = grp["id"]
    invs = client.get("/api/groups/invitations/mine", headers=bob["headers"]).json()["invitations"]
    client.post(f"/api/groups/invitations/by-id/{invs[0]['id']}/accept", headers=bob["headers"])

    exp = client.post(
        "/api/expenses",
        headers=alice["headers"],
        json={
            "group_id": gid,
            "title": "Cab",
            "category": "Transportation",
            "amount": "100.00",
            "currency": "USD",
            "paid_by_id": alice["user"]["id"],
            "split_method": "percentage",
            "allocations": [
                {"user_id": alice["user"]["id"], "value": "60"},
                {"user_id": bob["user"]["id"], "value": "40"},
            ],
        },
    ).json()

    bad = client.put(
        f"/api/expenses/{exp['id']}",
        headers=alice["headers"],
        json={"split_method": "exact"},
    )
    assert bad.status_code == 400
    assert "explicit allocations" in bad.json()["detail"].lower()


def test_dashboard_materializes_due_recurring_bills(client: TestClient):
    alice = register_and_auth(client, "Dash Recur", "dash_recur@slateapp.org", currency="INR")
    grp = client.post(
        "/api/groups",
        headers=alice["headers"],
        json={"name": "Home Bills", "category": "Household", "default_currency": "INR"},
    ).json()
    gid = grp["id"]

    past_date = (datetime.now(timezone.utc) - timedelta(days=35)).strftime("%Y-%m-%dT12:00:00Z")
    exp = client.post(
        "/api/expenses",
        headers=alice["headers"],
        json={
            "group_id": gid,
            "title": "Power Bill",
            "category": "Utilities",
            "amount": "500.00",
            "currency": "INR",
            "paid_by_id": alice["user"]["id"],
            "split_method": "equal",
            "expense_date": past_date,
            "recurrence_frequency": "monthly",
            "allocations": [{"user_id": alice["user"]["id"]}],
        },
    )
    assert exp.status_code == 201

    dash = client.get("/api/dashboard/summary?currency=INR", headers=alice["headers"])
    assert dash.status_code == 200
    # Original + materialized occurrence = 2 x 500.00 = 1000.00
    assert dash.json()["kpis"]["total_group_expenses"] == "1000.00"


def test_register_skips_expired_email_invitation_notification(client: TestClient, test_db):
    owner = register_and_auth(client, "Inv Owner", "inv_owner_exp@slateapp.org")
    grp = client.post(
        "/api/groups",
        headers=owner["headers"],
        json={"name": "Old Trip", "category": "Travel", "default_currency": "INR"},
    ).json()

    inv = client.post(
        f"/api/groups/{grp['id']}/invitations",
        headers=owner["headers"],
        json={"invited_email": "late_user@slateapp.org", "expires_in_hours": 1, "max_uses": 1},
    ).json()
    row = test_db.query(Invitation).filter(Invitation.id == inv["id"]).first()
    row.expires_at = datetime.now(timezone.utc) - timedelta(hours=2)
    test_db.commit()

    late = register_and_auth(client, "Late User", "late_user@slateapp.org")
    notifs = client.get("/api/notifications", headers=late["headers"]).json()["notifications"]
    assert notifs == []


def test_rate_limiter_prunes_idle_buckets():
    limiter = SlidingWindowRateLimiter()
    for i in range(1050):
        allowed, _, _ = limiter.check(f"ip:{i}", limit=10, window_seconds=0)
        assert allowed is True
    # Since window_seconds=0, idle buckets were pruned when exceeding 1024 (leaving only the latest batch)
    assert len(limiter._buckets) < 100


def test_update_expense_authorization_matches_delete(client: TestClient):
    alice = register_and_auth(client, "Auth Alice", "auth_upd_a@slateapp.org")
    bob = register_and_auth(client, "Auth Bob", "auth_upd_b@slateapp.org")
    carol = register_and_auth(client, "Auth Carol", "auth_upd_c@slateapp.org")

    grp = client.post(
        "/api/groups",
        headers=alice["headers"],
        json={
            "name": "Auth Group",
            "category": "Travel",
            "default_currency": "USD",
            "member_emails": ["auth_upd_b@slateapp.org", "auth_upd_c@slateapp.org"],
        },
    ).json()
    gid = grp["id"]
    for member in (bob, carol):
        invs = client.get("/api/groups/invitations/mine", headers=member["headers"]).json()["invitations"]
        client.post(f"/api/groups/invitations/by-id/{invs[0]['id']}/accept", headers=member["headers"])

    exp = client.post(
        "/api/expenses",
        headers=bob["headers"],
        json={
            "group_id": gid,
            "title": "Train Ticket",
            "category": "Transportation",
            "amount": "50.00",
            "currency": "USD",
            "paid_by_id": bob["user"]["id"],
            "split_method": "equal",
            "allocations": [{"user_id": alice["user"]["id"]}, {"user_id": bob["user"]["id"]}],
        },
    ).json()

    # Carol (non-creator, non-payer, non-admin) cannot edit Bob's expense
    denied = client.put(
        f"/api/expenses/{exp['id']}",
        headers=carol["headers"],
        json={"title": "Tampered"},
    )
    assert denied.status_code == 403

    # Bob (creator & payer) can edit
    ok = client.put(
        f"/api/expenses/{exp['id']}",
        headers=bob["headers"],
        json={"title": "Express Train Ticket"},
    )
    assert ok.status_code == 200
    assert ok.json()["title"] == "Express Train Ticket"


def test_avatar_and_receipt_reject_spoofed_magic_bytes(client: TestClient):
    user = register_and_auth(client, "Magic Bytes", "magicbytes@slateapp.org")

    spoofed_avatar = client.post(
        "/api/users/me/avatar",
        headers=user["headers"],
        files={"file": ("evil.png", io.BytesIO(b"not really a png image file"), "image/png")},
    )
    assert spoofed_avatar.status_code == 400

    valid_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDRfake"
    ok_avatar = client.post(
        "/api/users/me/avatar",
        headers=user["headers"],
        files={"file": ("pic.png", io.BytesIO(valid_png), "image/png")},
    )
    assert ok_avatar.status_code == 200
    # Clean up uploaded test file
    client.delete("/api/users/me/avatar", headers=user["headers"])

    spoofed_receipt = client.post(
        "/api/ai/scan-receipt",
        headers=user["headers"],
        files={"file": ("fake.jpg", io.BytesIO(b"<html>not an image</html>"), "image/jpeg")},
    )
    assert spoofed_receipt.status_code == 400


def test_ai_context_includes_budget_and_recurring_bills(client: TestClient, test_db):
    user = register_and_auth(client, "AI Context", "aictx@slateapp.org", currency="INR", country="IN")
    client.put(
        "/api/users/me",
        headers=user["headers"],
        json={"preferences": {"monthly_budget_minor": 1200000}},
    )
    grp = client.post(
        "/api/groups",
        headers=user["headers"],
        json={"name": "Hostel", "category": "Household", "default_currency": "INR"},
    ).json()
    future_date = (datetime.now(timezone.utc) + timedelta(days=1)).strftime("%Y-%m-%dT12:00:00Z")
    client.post(
        "/api/expenses",
        headers=user["headers"],
        json={
            "group_id": grp["id"],
            "title": "Monthly Rent",
            "category": "Rent",
            "amount": "8000.00",
            "currency": "INR",
            "paid_by_id": user["user"]["id"],
            "split_method": "equal",
            "expense_date": future_date,
            "recurrence_frequency": "monthly",
            "allocations": [{"user_id": user["user"]["id"]}],
        },
    )

    user_row = test_db.query(User).filter(User.email == "aictx@slateapp.org").first()
    ctx = build_verified_user_context(test_db, user_row)
    assert ctx["current_user"]["monthly_budget"] is not None
    assert ctx["current_user"]["monthly_budget"]["currency"] == "INR"
    assert "12,000.00" in ctx["current_user"]["monthly_budget"]["limit_formatted"]
    assert len(ctx["recurring_bills"]) == 1
    assert ctx["recurring_bills"][0]["title"] == "Monthly Rent"
    assert ctx["recurring_bills"][0]["frequency"] == "monthly"


def test_get_client_ip_prefers_x_forwarded_for():
    class _FakeClient:
        host = "10.0.0.1"

    class _FakeReq:
        def __init__(self, headers):
            self.headers = headers
            self.client = _FakeClient()

    assert _get_client_ip(_FakeReq({"x-forwarded-for": "203.0.113.5, 10.0.0.1"})) == "203.0.113.5"
    assert _get_client_ip(_FakeReq({"x-real-ip": "198.51.100.7"})) == "198.51.100.7"
    assert _get_client_ip(_FakeReq({})) == "10.0.0.1"


def test_gemini_retry_on_transient_503_and_error_translation():
    from unittest.mock import patch

    class _FakeApiErr(Exception):
        def __init__(self, code: int):
            super().__init__(f"HTTP {code}")
            self.code = code

    attempts = {"count": 0}

    class _FakeModels:
        def generate_content(self, **_kwargs):
            attempts["count"] += 1
            if attempts["count"] == 1:
                raise _FakeApiErr(503)
            return "ok-after-retry"

    class _FakeClient:
        models = _FakeModels()

    with patch("app.services.ai_service.time.sleep"):
        res = _generate_content_with_retry(
            _FakeClient(),
            model="gemini-3.5-flash-lite",
            contents="hi",
            config=None,
            api_error_cls=_FakeApiErr,
        )
    assert res == "ok-after-retry"
    assert attempts["count"] == 2

    # Non-transient 403 must NOT retry
    bad_attempts = {"count": 0}

    class _BadModels:
        def generate_content(self, **_kwargs):
            bad_attempts["count"] += 1
            raise _FakeApiErr(403)

    class _BadClient:
        models = _BadModels()

    raised = False
    try:
        with patch("app.services.ai_service.time.sleep"):
            _generate_content_with_retry(
                _BadClient(),
                model="gemini-3.5-flash-lite",
                contents="hi",
                config=None,
                api_error_cls=_FakeApiErr,
            )
    except _FakeApiErr:
        raised = True
    assert raised is True and bad_attempts["count"] == 1

    err_503 = _translate_gemini_error(_FakeApiErr(503), "gemini-3.5-flash-lite")
    assert err_503.status_code == 503
    assert "busy" in str(err_503).lower()


def test_health_alias_route_returns_ok(client: TestClient):
    r1 = client.get("/health")
    r2 = client.get("/api/health")
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r1.json() == r2.json()
    assert r1.json()["status"] == "ok"


def test_google_only_account_password_login_hint_and_whitespace_token(client: TestClient):
    from unittest.mock import patch

    fake_idinfo = {
        "iss": "https://accounts.google.com",
        "sub": "google-hint-sub-123",
        "email": "google_hint@slateapp.org",
        "email_verified": True,
        "name": "Google Hint User",
        "picture": None,
    }
    with patch("app.routers.auth.get_settings") as mock_settings, patch(
        "google.oauth2.id_token.verify_oauth2_token", return_value=fake_idinfo
    ):
        mock_settings.return_value.google_client_id = "12345-test.apps.googleusercontent.com"
        ok = client.post("/api/auth/google", json={"credential": "valid.mock.token"})
    assert ok.status_code == 200

    pw_attempt = client.post(
        "/api/auth/login",
        json={"email": "google_hint@slateapp.org", "password": "SomePassword123!"},
    )
    assert pw_attempt.status_code == 401
    assert "google" in pw_attempt.json()["detail"].lower()

    with patch("app.routers.auth.get_settings") as mock_settings:
        mock_settings.return_value.google_client_id = "12345-test.apps.googleusercontent.com"
        blank = client.post("/api/auth/google", json={"credential": "   ", "access_token": "  "})
    assert blank.status_code == 400


def test_magic_add_timeout_returns_504():
    from unittest.mock import MagicMock, patch
    from app.services.ai_service import AiServiceError, parse_expense_text_with_ai

    fake_settings = MagicMock()
    fake_settings.resolved_gemini_api_key.return_value = "fake-key"
    fake_settings.gemini_model = "gemini-3.5-flash-lite"
    fake_settings.gemini_timeout_seconds = 10.0

    with patch("app.services.ai_service.get_settings", return_value=fake_settings), patch(
        "app.services.ai_service._get_gemini_client"
    ) as mock_client:
        mock_client.return_value.models.generate_content.side_effect = TimeoutError("timed out")
        try:
            parse_expense_text_with_ai(
                "Dinner 500 split with Bob",
                current_user_id=1,
                default_currency="INR",
                members=[{"id": 1, "name": "Alice"}, {"id": 2, "name": "Bob"}],
            )
            assert False, "Expected AiServiceError"
        except AiServiceError as exc:
            assert exc.status_code == 504


def test_options_preflight_skips_rate_limit_and_429_has_cors_headers(client: TestClient):
    from unittest.mock import patch
    from app.core.rate_limit import rate_limiter

    rate_limiter.reset()
    origin = "http://localhost:5173"

    # OPTIONS preflight should never be rate-limited even when the IP bucket is exhausted
    with patch("app.main.rate_limiter.check", return_value=(False, 0, 60)):
        preflight = client.options(
            "/api/ai/status",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "Authorization",
            },
        )
        assert preflight.status_code == 200
        assert preflight.headers.get("access-control-allow-origin") == origin

        # Real rate-limited request MUST still carry CORS headers so browsers see JSON 429 (not CORS failure)
        limited = client.get("/api/currencies", headers={"Origin": origin})
        assert limited.status_code == 429
        assert limited.headers.get("access-control-allow-origin") == origin
        assert limited.json().get("error") == "rate_limited"
    rate_limiter.reset()
