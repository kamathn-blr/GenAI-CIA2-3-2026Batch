"""Outbound transactional email helper for group invitations (Resend API or SMTP).

Supports:
- Resend HTTP API (`RESEND_API_KEY` — recommended for Render/cloud hosts where SMTP ports may be blocked)
- Standard SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` — Gmail App Password, Brevo, Zoho, etc.)

All failures are caught and logged so group creation and invitations never break when
email delivery is unconfigured or temporarily unreachable.
"""
from __future__ import annotations

import html
import logging
import smtplib
import ssl
from email.message import EmailMessage
from typing import Any

import httpx

from app.config import get_settings

logger = logging.getLogger("slate.email")


def _build_invitation_content(
    *,
    group_name: str,
    inviter_name: str,
    invite_url: str,
    is_unregistered: bool,
) -> tuple[str, str, str]:
    """Return (subject, plain_text_body, html_body) for a group invitation email."""
    safe_group = html.escape(group_name)
    safe_inviter = html.escape(inviter_name)
    safe_url = html.escape(invite_url, quote=True)

    if is_unregistered:
        subject = f"{inviter_name} added you to \"{group_name}\" on SLATE"
        intro_text = (
            f"{inviter_name} added your email to the shared expense group \"{group_name}\" on SLATE "
            "so you can split bills right away."
        )
        cta_label = "Create Account & View Expenses"
        footer_text = (
            "Sign up (or continue with Google) using this email address to claim your account "
            "and see all expenses and balances automatically."
        )
    else:
        subject = f"You're invited to join \"{group_name}\" on SLATE"
        intro_text = f"{inviter_name} invited you to join the shared expense group \"{group_name}\" on SLATE."
        cta_label = "Review & Accept Invitation"
        footer_text = "This invitation link expires in 7 days. You only join after clicking Accept."

    plain_body = (
        f"{intro_text}\n\n"
        f"{cta_label}:\n{invite_url}\n\n"
        f"{footer_text}\n\n"
        "— SLATE · Split Fair. Settle Smart."
    )

    safe_intro = (
        f"<strong>{safe_inviter}</strong> added your email to the shared expense group "
        f"<strong>&ldquo;{safe_group}&rdquo;</strong> on SLATE so you can split bills right away."
        if is_unregistered
        else f"<strong>{safe_inviter}</strong> invited you to join the shared expense group "
        f"<strong>&ldquo;{safe_group}&rdquo;</strong> on SLATE."
    )

    html_body = f"""<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>{html.escape(subject)}</title>
</head>
<body style="margin:0;padding:24px;background:#f7f7f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Inter,Arial,sans-serif;color:#111111;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e5e5e2;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="padding:24px 28px 16px;border-bottom:1px solid #efefef;">
        <span style="display:inline-block;background:#111111;color:#ffffff;font-weight:700;font-size:13px;letter-spacing:0.06em;padding:5px 10px;border-radius:8px;">SLATE</span>
        <span style="margin-left:8px;font-size:12px;color:#71717a;">Split Fair. Settle Smart.</span>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#111111;">{html.escape(subject)}</h1>
        <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#3f3f46;">{safe_intro}</p>
        <p style="margin:0 0 24px;">
          <a href="{safe_url}" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:9px;">{html.escape(cta_label)}</a>
        </p>
        <p style="margin:0 0 10px;font-size:12px;line-height:1.5;color:#71717a;">{html.escape(footer_text)}</p>
        <p style="margin:0;font-size:11px;word-break:break-all;color:#a1a1aa;">Direct link: <a href="{safe_url}" style="color:#52525b;">{safe_url}</a></p>
      </td>
    </tr>
  </table>
</body>
</html>"""

    return subject, plain_body, html_body


def _send_via_resend(
    *,
    api_key: str,
    from_addr: str,
    to_email: str,
    subject: str,
    plain_body: str,
    html_body: str,
    timeout_seconds: float,
) -> dict[str, Any]:
    resp = httpx.post(
        "https://api.resend.com/emails",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json={
            "from": from_addr,
            "to": [to_email],
            "subject": subject,
            "text": plain_body,
            "html": html_body,
        },
        timeout=timeout_seconds,
    )
    if 200 <= resp.status_code < 300:
        return {"sent": True, "status": "sent", "provider": "resend", "error": None}
    detail = resp.text[:240].strip() or f"HTTP {resp.status_code}"
    logger.warning("Resend invite email failed for %s: %s", to_email, detail)
    return {"sent": False, "status": "failed", "provider": "resend", "error": detail}


def _send_via_smtp(
    *,
    host: str,
    port: int,
    username: str,
    password: str,
    use_tls: bool,
    use_ssl: bool,
    from_addr: str,
    to_email: str,
    subject: str,
    plain_body: str,
    html_body: str,
    timeout_seconds: float,
) -> dict[str, Any]:
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = from_addr
    msg["To"] = to_email
    msg.set_content(plain_body)
    msg.add_alternative(html_body, subtype="html")

    if use_ssl or port == 465:
        context = ssl.create_default_context()
        with smtplib.SMTP_SSL(host, port, timeout=timeout_seconds, context=context) as server:
            if username:
                server.login(username, password)
            server.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=timeout_seconds) as server:
            server.ehlo()
            if use_tls:
                context = ssl.create_default_context()
                server.starttls(context=context)
                server.ehlo()
            if username:
                server.login(username, password)
            server.send_message(msg)

    return {"sent": True, "status": "sent", "provider": "smtp", "error": None}


def send_group_invitation_email(
    *,
    to_email: str,
    group_name: str,
    inviter_name: str,
    invite_url: str,
    is_unregistered: bool = False,
) -> dict[str, Any]:
    """Send a group invitation email via the configured provider (Resend API or SMTP).

    Never raises; returns a status dict:
    `{"sent": bool, "status": "sent" | "skipped_unconfigured" | "failed", "provider": str | None, "error": str | None}`
    """
    settings = get_settings()
    provider = settings.resolved_email_provider()
    if not provider:
        return {"sent": False, "status": "skipped_unconfigured", "provider": None, "error": None}

    from_addr = settings.email_from.strip() or (
        settings.smtp_username.strip() if provider == "smtp" else ""
    )
    if not from_addr:
        logger.warning("Email provider '%s' configured but EMAIL_FROM is empty.", provider)
        return {
            "sent": False,
            "status": "skipped_unconfigured",
            "provider": provider,
            "error": "EMAIL_FROM is not configured.",
        }

    subject, plain_body, html_body = _build_invitation_content(
        group_name=group_name,
        inviter_name=inviter_name,
        invite_url=invite_url,
        is_unregistered=is_unregistered,
    )

    try:
        if provider == "resend":
            return _send_via_resend(
                api_key=settings.resend_api_key.strip(),
                from_addr=from_addr,
                to_email=to_email,
                subject=subject,
                plain_body=plain_body,
                html_body=html_body,
                timeout_seconds=settings.email_timeout_seconds,
            )
        return _send_via_smtp(
            host=settings.smtp_host.strip(),
            port=settings.smtp_port,
            username=settings.smtp_username.strip(),
            password=settings.smtp_password,
            use_tls=settings.smtp_use_tls,
            use_ssl=settings.smtp_use_ssl,
            from_addr=from_addr,
            to_email=to_email,
            subject=subject,
            plain_body=plain_body,
            html_body=html_body,
            timeout_seconds=settings.email_timeout_seconds,
        )
    except Exception as exc:
        logger.warning("Invite email delivery failed (%s) to %s: %s", provider, to_email, exc)
        return {
            "sent": False,
            "status": "failed",
            "provider": provider,
            "error": exc.__class__.__name__,
        }
