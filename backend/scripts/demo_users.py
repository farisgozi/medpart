"""Akun demo tiga role — auth mandiri (password di MongoDB)."""

import asyncio
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from lib.authz import ENV
from lib.db import db, ensure_indexes
from lib.util import iso_utc
from session_auth import hash_password

DEMO_USERS = [
    {
        "user_id": "demo-admin",
        "email": "admin@demo.medpart.test",
        "nama": "Admin Medpart",
        "nim": None,
        "program_studi": None,
        "role": "admin",
    },
    {
        "user_id": "seed-bem",
        "email": "panitia@demo.medpart.test",
        "nama": "Rina Kartika",
        "nim": "418250100777",
        "program_studi": "Teknik Informatika",
        "role": "panitia",
    },
    {
        "user_id": "demo-mhs",
        "email": "mahasiswa@demo.medpart.test",
        "nama": "Nadia Putri",
        "nim": "418250100123",
        "program_studi": "Sistem Informasi",
        "role": "mahasiswa",
    },
]


async def setup_demo_users() -> None:
    pwd = os.environ.get("TEST_ACCOUNT_PASSWORD", "MedpartTesting26!").strip()
    if len(pwd) < 6:
        raise SystemExit("Password demo terlalu pendek (min. 6 karakter)")
    await ensure_indexes()
    ph = hash_password(pwd)
    for u in DEMO_USERS:
        doc = {**u, "password_hash": ph, "env": ENV, "demo": True}
        await db.users.update_one(
            {"user_id": u["user_id"]},
            {"$set": doc, "$setOnInsert": {"created_at": iso_utc()}},
            upsert=True,
        )
        print(f"  {u['role']:10} {u['email']}")
    # Panitia seed BEM → akun demo panitia
    await db.panitia.update_one(
        {"id": "pan-bem"},
        {"$set": {"user_id": "seed-bem"}},
        upsert=True,
    )
    print("Selesai. Jalankan: python seed.py")


if __name__ == "__main__":
    asyncio.run(setup_demo_users())