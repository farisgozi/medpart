"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)


def _id() -> IndexModel:
    return IndexModel([("id", ASCENDING)], name="id", unique=True)


# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "users": [
        IndexModel([("user_id", ASCENDING)], name="user_id", unique=True),
        IndexModel([("nim", ASCENDING)], name="nim_unique", unique=True,
                   partialFilterExpression={"nim": {"$type": "string"}}),
        IndexModel([("env", ASCENDING), ("role", ASCENDING)], name="env_role"),
    ],
    "panitia": [_id(), IndexModel([("user_id", ASCENDING)], name="user_id", unique=True)],
    "kategori": [_id()],
    "pengajuan": [
        _id(),
        IndexModel([("id_panitia", ASCENDING), ("created_at", DESCENDING)], name="panitia_created"),
        IndexModel([("status", ASCENDING), ("created_at", DESCENDING)], name="status_created"),
    ],
    "events": [
        _id(),
        IndexModel([("tanggal_mulai", ASCENDING)], name="tanggal_mulai"),
        IndexModel([("id_panitia", ASCENDING), ("tanggal_mulai", DESCENDING)], name="panitia_tanggal"),
    ],
    "pendaftaran": [
        _id(),
        IndexModel([("id_event", ASCENDING), ("id_mahasiswa", ASCENDING)], name="event_mahasiswa", unique=True),
        IndexModel([("id_event", ASCENDING), ("nim", ASCENDING)], name="event_nim", unique=True),
        IndexModel([("id_mahasiswa", ASCENDING), ("tanggal_daftar", DESCENDING)], name="mahasiswa_tanggal"),
    ],
    "kehadiran": [
        _id(),
        IndexModel([("id_pendaftaran", ASCENDING)], name="pendaftaran", unique=True),
        IndexModel([("id_event", ASCENDING), ("status_hadir", ASCENDING)], name="event_status"),
    ],
    "bookmarks": [
        IndexModel([("id_mahasiswa", ASCENDING), ("id_event", ASCENDING)], name="mahasiswa_event", unique=True),
    ],
    "pengingat": [
        IndexModel([("id_mahasiswa", ASCENDING), ("id_event", ASCENDING)], name="mahasiswa_event", unique=True),
        IndexModel([("terkirim", ASCENDING), ("waktu_ingat", ASCENDING)], name="due"),
    ],
    "draft_sertifikat": [_id(), IndexModel([("id_event", ASCENDING)], name="event", unique=True)],
    "sertifikat": [
        _id(),
        IndexModel([("id_pendaftaran", ASCENDING)], name="pendaftaran", unique=True),
        IndexModel([("qr_verifikasi", ASCENDING)], name="qr", unique=True),
        IndexModel([("id_mahasiswa", ASCENDING), ("tanggal_terbit", DESCENDING)], name="mahasiswa"),
        IndexModel([("id_event", ASCENDING)], name="event"),
    ],
    "notifikasi": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created")],
    "role_requests": [
        _id(),
        IndexModel([("status", ASCENDING), ("created_at", DESCENDING)], name="status_created"),
        IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
    ],
    "files": [_id()],
    "cron_runs": [IndexModel([("run_id", ASCENDING)], name="run_id", unique=True)],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
