import logging
import os
import smtplib
from email.message import EmailMessage
from html import escape
from uuid import uuid4

import httpx
from fastapi import HTTPException

from email_guard import _assert_safe_email

logger = logging.getLogger(__name__)
EMAIL_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
EMAIL_FROM_NAME = "Medpart"
EMAIL_REPLY_TO = None
BILLING_CODES = ("insufficient_credits", "integration_disabled", "daily_limit_reached")
MAX_RECIPIENTS = 50


def _email_mode() -> str:
    if (os.environ.get("EMERGENT_EMAIL_KEY") or "").strip():
        return "emergent"
    mode = (os.environ.get("EMAIL_MODE") or "log").strip().lower()
    if mode in ("log", "smtp", "emergent"):
        return mode
    return "log"


def deliverable(addresses: list[str]) -> list[str]:
    seen: list[str] = []
    for a in addresses:
        a = (a or "").strip().lower()
        if a and "@" in a and not a.endswith(".test") and a not in seen:
            seen.append(a)
    return seen


async def _send_smtp(*, to: list[str], subject: str, html: str, bcc: list[str] | None) -> str:
    host = os.environ.get("SMTP_HOST", "")
    port = int(os.environ.get("SMTP_PORT", "587"))
    user = os.environ.get("SMTP_USER", "")
    password = os.environ.get("SMTP_PASSWORD", "")
    from_addr = os.environ.get("SMTP_FROM", user or "noreply@localhost")
    if not host:
        raise HTTPException(503, "SMTP_HOST belum dikonfigurasi")

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{EMAIL_FROM_NAME} <{from_addr}>"
    msg["To"] = ", ".join(to)
    if bcc:
        msg["Bcc"] = ", ".join(bcc)
    msg.set_content("Lihat versi HTML dari email ini.")
    msg.add_alternative(html, subtype="html")

    with smtplib.SMTP(host, port, timeout=30) as smtp:
        if os.environ.get("SMTP_TLS", "1") != "0":
            smtp.starttls()
        if user:
            smtp.login(user, password)
        smtp.send_message(msg)
    return f"smtp-{uuid4().hex[:12]}"


async def send_email(*, to: list[str], subject: str, html: str, bcc: list[str] | None = None,
                     idempotency_key: str | None = None) -> str:
    _assert_safe_email(subject, html)
    mode = _email_mode()

    if mode == "log":
        logger.info(
            "EMAIL[log] to=%s bcc=%s subject=%s idem=%s",
            to,
            bcc,
            subject,
            idempotency_key,
        )
        return f"log-{uuid4().hex[:12]}"

    if mode == "smtp":
        return await _send_smtp(to=to, subject=subject, html=html, bcc=bcc)

    key = os.environ["EMERGENT_EMAIL_KEY"]
    payload: dict = {"to": to, "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME}
    if bcc:
        payload["bcc"] = bcc
    if EMAIL_REPLY_TO:
        payload["contact_email"] = EMAIL_REPLY_TO
    if idempotency_key:
        payload["idempotency_key"] = idempotency_key
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(
            f"{EMAIL_BASE.rstrip('/')}/api/v1/email/send",
            headers={"X-Email-Key": key},
            json=payload,
        )
    if resp.status_code == 202:
        return resp.json().get("id", "")
    try:
        err = resp.json()
    except ValueError:
        err = {}
    if err.get("code") in BILLING_CODES:
        logger.warning("Email paused: %s: %s", err.get("code"), err.get("message", ""))
        raise HTTPException(503, "Email is temporarily unavailable")
    if resp.status_code == 422:
        logger.warning("Email rejected: %s", err.get("error") or resp.text[:200])
        raise HTTPException(422, "This email could not be sent")
    if resp.status_code == 429:
        raise HTTPException(429, "Too many emails, try again in a few minutes")
    logger.error("Email send failed: %s %s", resp.status_code, resp.text[:200])
    raise HTTPException(502, "Failed to send email")


async def send_batched(recipients: list[str], subject: str, html: str, key_prefix: str) -> tuple[list[str], list[str]]:
    sent: list[str] = []
    failed: list[str] = []
    targets = deliverable(recipients)
    for i in range(0, len(targets), MAX_RECIPIENTS):
        batch = targets[i:i + MAX_RECIPIENTS]
        try:
            await send_email(to=[batch[0]], bcc=batch[1:] or None, subject=subject, html=html,
                             idempotency_key=f"{key_prefix}-{i}")
            sent += batch
        except (HTTPException, ValueError, httpx.HTTPError) as exc:
            logger.warning("Batch email failed (%s): %s", key_prefix, getattr(exc, "detail", exc))
            failed += batch
    return sent, failed


def email_layout(title: str, paragraphs: list[str], cta_label: str | None, cta_url: str | None) -> str:
    body = "".join(f'<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2C3A58">{p}</p>' for p in paragraphs)
    cta = ""
    if cta_label and cta_url and cta_url.startswith("https://"):
        cta = (f'<p style="margin:22px 0"><a href="{escape(cta_url, quote=True)}" '
               f'style="background:#1E4A8F;color:#ffffff;text-decoration:none;padding:12px 22px;'
               f'border-radius:10px;font-weight:bold;font-size:14px;display:inline-block">{escape(cta_label)}</a></p>')
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F8;padding:24px 0">'
        '<tr><td align="center">'
        '<table role="presentation" width="560" cellpadding="0" cellspacing="0" '
        'style="background:#ffffff;border:1px solid #D8E2F0;border-radius:16px;font-family:Arial,Helvetica,sans-serif">'
        '<tr><td style="padding:28px 32px 8px">'
        '<table role="presentation" cellpadding="0" cellspacing="0"><tr>'
        '<td style="background:#1E4A8F;color:#ffffff;font-weight:bold;font-size:18px;width:36px;height:36px;'
        'text-align:center;border-radius:10px">M</td>'
        '<td style="padding-left:10px;font-weight:bold;font-size:18px;color:#1E4A8F">Medpart</td></tr></table>'
        f'<h1 style="margin:22px 0 14px;font-size:21px;color:#111C34">{title}</h1>'
        f'{body}{cta}'
        '</td></tr>'
        '<tr><td style="padding:16px 32px 26px;border-top:1px solid #EEF2F8;font-size:12px;color:#8E9EB8">'
        'Dikirim oleh Medpart &middot; Event kampus dalam satu tempat. '
        'Medpart tidak pernah meminta kata sandi Anda lewat email.'
        '</td></tr></table></td></tr></table>'
    )