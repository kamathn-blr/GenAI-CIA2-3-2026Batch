"""Tests for outbound group invitation emails (Resend API, SMTP, unconfigured & failure fallbacks)."""
from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from app.config import Settings
from app.services.email_service import send_group_invitation_email
from tests.conftest import register_and_auth


def test_email_service_skips_when_unconfigured():
    cfg = Settings(email_provider="auto", resend_api_key="", smtp_host="", email_from="")
    with patch("app.services.email_service.get_settings", return_value=cfg):
        res = send_group_invitation_email(
            to_email="friend@example.com",
            group_name="Goa Trip",
            inviter_name="Shaurya",
            invite_url="https://slate-split.vercel.app/join/tok123",
            is_unregistered=True,
        )
    assert res == {"sent": False, "status": "skipped_unconfigured", "provider": None, "error": None}


def test_email_service_sends_via_resend_api_and_escapes_html():
    cfg = Settings(
        email_provider="auto",
        resend_api_key="re_test_123",
        email_from="SLATE <invites@slate.example>",
    )
    mock_resp = SimpleNamespace(status_code=200, text='{"id":"em_1"}')
    with (
        patch("app.services.email_service.get_settings", return_value=cfg),
        patch("app.services.email_service.httpx.post", return_value=mock_resp) as mock_post,
    ):
        res = send_group_invitation_email(
            to_email="ajay@example.com",
            group_name="Goa <Trip> & Fun",
            inviter_name="Navaneeth",
            invite_url="https://slate-split.vercel.app/join/abc",
            is_unregistered=True,
        )
    assert res == {"sent": True, "status": "sent", "provider": "resend", "error": None}
    assert mock_post.called
    payload = mock_post.call_args.kwargs["json"]
    assert payload["to"] == ["ajay@example.com"]
    assert payload["from"] == "SLATE <invites@slate.example>"
    assert "https://slate-split.vercel.app/join/abc" in payload["html"]
    assert "&lt;Trip&gt;" in payload["html"]
    assert "Goa <Trip> & Fun" in payload["text"]


def test_email_service_sends_via_smtp_with_starttls():
    cfg = Settings(
        email_provider="smtp",
        smtp_host="smtp.gmail.com",
        smtp_port=587,
        smtp_username="sender@gmail.com",
        smtp_password="app-password",
        smtp_use_tls=True,
        smtp_use_ssl=False,
        email_from="",
    )
    mock_server = MagicMock()
    mock_smtp_cls = MagicMock()
    mock_smtp_cls.return_value.__enter__.return_value = mock_server
    with (
        patch("app.services.email_service.get_settings", return_value=cfg),
        patch("app.services.email_service.smtplib.SMTP", mock_smtp_cls),
    ):
        res = send_group_invitation_email(
            to_email="bob@example.com",
            group_name="Bangalore Trip",
            inviter_name="Navaneeth Sir",
            invite_url="https://slate-split.vercel.app/join/xyz",
            is_unregistered=False,
        )
    assert res == {"sent": True, "status": "sent", "provider": "smtp", "error": None}
    assert mock_server.starttls.called
    mock_server.login.assert_called_once_with("sender@gmail.com", "app-password")
    assert mock_server.send_message.called
    sent_msg = mock_server.send_message.call_args.args[0]
    assert sent_msg["To"] == "bob@example.com"
    assert sent_msg["From"] == "sender@gmail.com"


def test_group_routes_dispatch_invite_emails_and_survive_delivery_failure(client: TestClient):
    owner = register_and_auth(client, "Mail Owner", "mail_owner@slateapp.org", currency="INR")
    existing = register_and_auth(client, "Mail Peer", "mail_peer@slateapp.org", currency="INR")

    with patch(
        "app.routers.groups.send_group_invitation_email",
        return_value={"sent": True, "status": "sent", "provider": "resend", "error": None},
    ) as mock_send:
        grp_resp = client.post(
            "/api/groups",
            headers=owner["headers"],
            json={
                "name": "Email Test Trip",
                "category": "Travel",
                "default_currency": "INR",
                "member_emails": ["mail_peer@slateapp.org", "unreg_mail@example.com"],
            },
        )
    assert grp_resp.status_code == 201, grp_resp.text
    grp = grp_resp.json()
    gid = grp["id"]
    assert grp["emails_sent_count"] == 2
    assert mock_send.call_count == 2
    assert all(lnk["email_sent"] is True for lnk in grp["invite_links"])
    unreg_link = next(l for l in grp["invite_links"] if l["email"] == "unreg_mail@example.com")
    peer_link = next(l for l in grp["invite_links"] if l["email"] == "mail_peer@slateapp.org")
    assert unreg_link["status"] == "added_unregistered"
    assert peer_link["status"] == "invited"

    # Adding another unregistered email when email delivery fails should STILL succeed (201)
    with patch(
        "app.routers.groups.send_group_invitation_email",
        return_value={"sent": False, "status": "failed", "provider": "smtp", "error": "TimeoutError"},
    ):
        add_resp = client.post(
            f"/api/groups/{gid}/members",
            headers=owner["headers"],
            json={"identifier": "fallback_mail@example.com", "role": "member"},
        )
    assert add_resp.status_code == 201, add_resp.text
    assert add_resp.json()["email_sent"] is False
    assert add_resp.json()["email_status"] == "failed"
    assert add_resp.json()["invite_url"].startswith("http")

    # Updating a guest's email triggers a new invite email & returns status
    guest = client.post(
        f"/api/groups/{gid}/members",
        headers=owner["headers"],
        json={"full_name": "Guest Mail", "role": "member"},
    ).json()["member"]
    with patch(
        "app.routers.groups.send_group_invitation_email",
        return_value={"sent": True, "status": "sent", "provider": "resend", "error": None},
    ) as mock_upd_send:
        upd_resp = client.patch(
            f"/api/groups/{gid}/members/{guest['user_id']}",
            headers=owner["headers"],
            json={"full_name": "Guest Mail", "email": "guest_attached@example.com"},
        )
    assert upd_resp.status_code == 200, upd_resp.text
    assert upd_resp.json()["email_sent"] is True
    assert mock_upd_send.called

    # Email-locked invitation link also dispatches email
    with patch(
        "app.routers.groups.send_group_invitation_email",
        return_value={"sent": True, "status": "sent", "provider": "resend", "error": None},
    ):
        inv_resp = client.post(
            f"/api/groups/{gid}/invitations",
            headers=owner["headers"],
            json={"invited_email": "direct_inv@example.com"},
        )
    assert inv_resp.status_code == 201, inv_resp.text
    assert inv_resp.json()["email_sent"] is True
    assert existing["user"]["email"] == "mail_peer@slateapp.org"
