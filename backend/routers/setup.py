"""Sekali pakai: isi akun demo + data contoh di DB production (Vercel)."""

import importlib.util
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request

from routers.cron import _cron_bearer_ok

router = APIRouter(prefix="/setup", tags=["setup"])

_BACKEND = Path(__file__).resolve().parents[1]


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, _BACKEND / filename)
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader
    spec.loader.exec_module(mod)
    return mod


@router.get("/ping-db")
async def ping_db(request: Request):
    if not _cron_bearer_ok(request):
        raise HTTPException(401, "Unauthorized")
    try:
        from lib.document_db import db_conn

        from lib.db import db

        async with db_conn() as conn:
            row = await (await conn.execute("SELECT 1 AS n")).fetchone()
        sample = await db.kategori.find({}, {"_id": 0}).to_list(3)
        return {"ok": True, "n": row["n"] if row else None, "kategori_n": len(sample)}
    except Exception as exc:
        return {"ok": False, "error": type(exc).__name__, "detail": str(exc)}


@router.post("/seed-demo")
async def seed_demo(request: Request):
    """Jalankan sekali setelah Postgres terhubung. Auth: Authorization: Bearer <CRON_SECRET>."""
    if not _cron_bearer_ok(request):
        raise HTTPException(401, "Unauthorized")
    try:
        demo = _load("demo_users", "scripts/demo_users.py")
        await demo.setup_demo_users()
        seed_mod = _load("seed", "seed.py")
        await seed_mod.seed(reset=False)
    except Exception as exc:
        raise HTTPException(500, f"Seed gagal: {type(exc).__name__}: {exc}") from exc
    return {
        "ok": True,
        "message": "Akun demo siap. Password = TEST_ACCOUNT_PASSWORD di Vercel. Data event ikut jika seed selesai.",
    }