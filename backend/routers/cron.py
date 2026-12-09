"""Platform cron webhook: delivers due event reminders (Pengingat) by email + in-app notification."""

import hmac
import logging
import os
import secrets
from collections import defaultdict
from html import escape

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request
from lib.db import DuplicateKeyError

from emailer import email_layout, send_batched
from lib.db import db
from lib.util import hhmm, iso_utc, notify, parse_dt, public_base_url, now_utc, tanggal_id

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/cron")


async def process_due_reminders(base_url: str) -> dict:
    now = iso_utc()
    due = await db.pengingat.find({"terkirim": False, "waktu_ingat": {"$lte": now}}, {"_id": 0}).to_list(1000)
    by_event: dict[str, list[dict]] = defaultdict(list)
    for r in due:  # claim each reminder once, even if two runs overlap
        claimed = await db.pengingat.find_one_and_update({"id": r["id"], "terkirim": False},
                                                         {"$set": {"terkirim": True, "dikirim_pada": now}})
        if claimed:
            by_event[r["id_event"]].append(r)
    total = 0
    for event_id, rems in by_event.items():
        ev = await db.events.find_one({"id": event_id}, {"_id": 0})
        if not ev or parse_dt(ev["tanggal_selesai"]) < now_utc():
            continue
        when = f"{tanggal_id(ev['tanggal_mulai'])} pukul {hhmm(ev['tanggal_mulai'])} WIB"
        for r in rems:
            await notify(r["id_mahasiswa"], "Pengingat event", f"{ev['nama_event']} dimulai {when}.", f"/event/{event_id}")
        users = {u["user_id"]: u.get("email") async for u in db.users.find(
            {"user_id": {"$in": [r["id_mahasiswa"] for r in rems]}}, {"_id": 0, "user_id": 1, "email": 1})}
        html = email_layout(
            f"Pengingat: {escape(ev['nama_event'])}",
            [f"Event yang Anda simpan akan dimulai <strong>{escape(when)}</strong>.",
             f"Lokasi: {escape(ev['lokasi_kampus'])}, {escape(ev['gedung'])} lantai {escape(ev['lantai'])}, "
             f"{escape(ev['nama_ruangan'])}.",
             "Jangan lupa membawa perangkat untuk memindai QR check-in di lokasi."],
            "Lihat detail event", f"{base_url}/event/{event_id}" if base_url else None)
        sent, failed = await send_batched([users.get(r["id_mahasiswa"]) or "" for r in rems],
                                          f"Pengingat event: {ev['nama_event']}", html, key_prefix=f"remind-{event_id}-{now}")
        for r in rems:
            email = (users.get(r["id_mahasiswa"]) or "").lower()
            status = "terkirim" if email in sent else ("gagal" if email in failed else "aplikasi")
            await db.pengingat.update_one({"id": r["id"]}, {"$set": {"email_status": status}})
        total += len(rems)
    return {"diproses": total}


async def _run(base_url: str) -> None:
    try:
        result = await process_due_reminders(base_url)
        logger.info("Reminder cron done: %s", result)
    except Exception:
        logger.exception("Reminder cron failed")


def _cron_bearer_ok(request: Request) -> bool:
    for key in ("CRON_SECRET", "WEBHOOK_CRON_SECRET"):
        secret = (os.environ.get(key) or "").strip()
        if not secret:
            continue
        auth = request.headers.get("authorization", "")
        token = auth[7:].strip() if auth.lower().startswith("bearer ") else ""
        if token and hmac.compare_digest(token, secret):
            return True
    return False


@router.get("/pengingat")
async def cron_pengingat_vercel(request: Request):
    """Dipanggil otomatis oleh Vercel Cron (GET + header x-vercel-cron + Bearer CRON_SECRET)."""
    is_vercel = request.headers.get("x-vercel-cron") == "1"
    if not is_vercel:
        raise HTTPException(404, "Not found")
    if not _cron_bearer_ok(request):
        raise HTTPException(401, "Unauthorized")
    run_id = request.headers.get("x-vercel-cron-job-id") or secrets.token_hex(8)
    try:
        await db.cron_runs.insert_one({"run_id": str(run_id), "schedule_id": "vercel", "created_at": iso_utc()})
    except DuplicateKeyError:
        return {"status": "duplicate"}
    result = await process_due_reminders(public_base_url(request))
    return {"status": "ok", **result}


@router.post("/pengingat", status_code=202)
async def cron_pengingat(request: Request, background: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    secret = os.environ.get("WEBHOOK_CRON_SECRET", "")
    auth = request.headers.get("authorization", "")
    token = auth[7:].strip() if auth.lower().startswith("bearer ") else ""
    if not secret or not token or not hmac.compare_digest(token, secret):
        raise HTTPException(401, "Unauthorized")
    try:
        envelope = await request.json()
    except ValueError:
        raise HTTPException(400, "Invalid body")
    if not isinstance(envelope, dict):
        raise HTTPException(400, "Invalid body")
    run_id = request.headers.get("x-webhook-id") or envelope.get("run_id")
    if not run_id:
        raise HTTPException(400, "Missing run id")
    try:
        await db.cron_runs.insert_one({"run_id": str(run_id), "schedule_id": envelope.get("schedule_id"), "created_at": iso_utc()})
    except DuplicateKeyError:
        return {"status": "duplicate"}
    background.add_task(_run, public_base_url(request))
    return {"status": "accepted"}
