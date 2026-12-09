"""Small shared helpers: ids, codes, timezone-aware datetimes, public URL, in-app notifications."""

import os
import re
import secrets
import uuid
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from fastapi import Request

from lib.db import db

TZ = ZoneInfo(os.environ.get("APP_TZ") or "Asia/Jakarta")
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
_STOP = {"dan", "di", "ke", "the", "of", "untuk", "yang", "dengan", "bagi"}
BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus",
         "September", "Oktober", "November", "Desember"]


def new_id() -> str:
    return str(uuid.uuid4())


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def iso_utc(dt: datetime | None = None) -> str:
    return (dt or now_utc()).astimezone(timezone.utc).isoformat(timespec="seconds")


def iso_local(dt: datetime) -> str:
    return dt.astimezone(TZ).isoformat(timespec="seconds")


def parse_dt(value: str) -> datetime:
    """ISO string -> aware datetime; a naive value is read as campus local time (APP_TZ)."""
    dt = datetime.fromisoformat(value)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=TZ)
    return dt


def hhmm(value: str) -> str:
    return parse_dt(value).astimezone(TZ).strftime("%H.%M")


def tanggal_id(value: str) -> str:
    d = parse_dt(value).astimezone(TZ)
    return f"{d.day} {BULAN[d.month - 1]} {d.year}"


def random_code(n: int = 6) -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(n))


def acronym(name: str) -> str:
    words = [w for w in re.findall(r"[A-Za-z0-9]+", name) if w.lower() not in _STOP]
    ac = "".join(w[0] for w in words).upper()[:3]
    return (ac or "EVT").ljust(3, "X")


def public_base_url(request: Request) -> str:
    """https origin of this app as reached by the caller (ingress Host), for links in emails."""
    host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(",")[0].strip()
    if host and not host.startswith(("localhost", "127.0.0.1", "0.0.0.0")):
        return f"https://{host}"
    return (os.environ.get("APP_URL") or "").strip().rstrip("/")


async def notify(user_id: str, judul: str, pesan: str, link: str | None = None) -> None:
    await db.notifikasi.insert_one({
        "id": new_id(), "user_id": user_id, "judul": judul, "pesan": pesan,
        "link": link, "dibaca": False, "created_at": iso_utc(),
    })
