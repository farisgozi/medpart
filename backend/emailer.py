import logging
import os
from html import escape

import httpx
from fastapi import HTTPException

from email_guard import _assert_safe_email

logger = logging.getLogger(__name__)
# `or`, not a default= argument: the platform sets this to "" when it has no value.
EMAIL_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
EMAIL_FROM_NAME = "Medpart"
EMAIL_REPLY_TO = None
BILLING_CODES = ("insufficient_credits", "integration_disabled", "daily_limit_reached")
MAX_RECIPIENTS = 50


def deliverable(addresses: list[str]) -> list[str]:
    """Drop seeded demo participants (.test domains have no inbox) and duplicates."""
    seen: list[str] = []
    for a in addresses:
        a = (a or "").strip().lower()
        if a and "@" in a and not a.endswith(".test") and a not in seen:
            seen.append(a)
    return seen


async def send_email(*, to: list[str], subject: str, html: str, bcc: list[str] | None = None,
                     idempotency_key: str | None = None) -> str:
    """Send one email; `html` comes from a server-side template (G4). Returns the provider id."""
    _assert_safe_email(subject, html)
    key = os.environ.get("EMERGENT_EMAIL_KEY")
    if not key:  # email_init has not run for this app
        raise HTTPException(503, "Email is not configured yet")
    payload: dict = {"to": to, "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME}
    if bcc:
        payload["bcc"] = bcc
    if EMAIL_REPLY_TO:
        payload["contact_email"] = EMAIL_REPLY_TO
    if idempotency_key:
        payload["idempotency_key"] = idempotency_key
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(f"{EMAIL_BASE.rstrip('/')}/api/v1/email/send",
                                 headers={"X-Email-Key": key}, json=payload)
    if resp.status_code == 202:
        return resp.json().get("id", "")
    try:
        err = resp.json()
    except ValueError:
        err = {}
    if err.get("code") in BILLING_CODES:  # the owner's account state, not a transient error
        logger.warning("Email paused: %s: %s", err.get("code"), err.get("message", ""))
        raise HTTPException(503, "Email is temporarily unavailable")
    if resp.status_code == 422:  # undeliverable recipient, or the content gate blocked it
        logger.warning("Email rejected: %s", err.get("error") or resp.text[:200])
        raise HTTPException(422, "This email could not be sent")
    if resp.status_code == 429:
        raise HTTPException(429, "Too many emails, try again in a few minutes")
    logger.error("Email send failed: %s %s", resp.status_code, resp.text[:200])
    raise HTTPException(502, "Failed to send email")


async def send_batched(recipients: list[str], subject: str, html: str, key_prefix: str) -> tuple[list[str], list[str]]:
    """One email per batch of <=50 recipients via BCC, so participants never see each other.
    Returns (sent, failed) address lists."""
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
    """Server-side template: every interpolated value must already be escaped by the caller."""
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
