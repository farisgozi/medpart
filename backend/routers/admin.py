"""Admin Sistem: UC-11 review, UC-12 approve, UC-13 reject proposals; UC-15 role requests;
UC-16 recap; Users page (role management)."""

import logging
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pymongo import ReturnDocument

from lib.authz import ENV, IN_ENV, RANK, ROLES, effective_role, require_role
from lib.db import db
from lib.services import kategori_map, pengajuan_out
from lib.util import iso_utc, new_id, notify, now_utc, parse_dt, random_code
from models.certificate import RekapEvent, RekapKategori, RekapOut, RekapRingkasan
from models.event import PengajuanOut, TolakIn
from models.user import RoleDecisionIn, RoleIn, RoleOut, RoleRequest, UserRow, UsersPage

logger = logging.getLogger(__name__)
router = APIRouter()
admin_only = require_role("admin")

EVENT_FIELDS = ("id_kategori", "deskripsi", "tanggal_mulai", "tanggal_selesai", "lokasi_kampus", "gedung", "lantai",
                "nama_ruangan", "kuota", "checkin_mulai", "checkin_selesai", "checkout_mulai", "checkout_selesai")


async def _panitia_user(id_panitia: str) -> str | None:
    p = await db.panitia.find_one({"id": id_panitia}, {"_id": 0, "user_id": 1})
    return p["user_id"] if p else None


# ---- Pengajuan (UC-11..13) ----------------------------------------------------------------------

@router.get("/admin/pengajuan", response_model=list[PengajuanOut])
async def list_pengajuan(status: Literal["menunggu", "disetujui", "ditolak"] | None = None, admin: dict = Depends(admin_only)):
    filt = {"status": status} if status else {}
    docs = await db.pengajuan.find(filt, {"_id": 0}).sort("created_at", -1).to_list(500)
    kmap = await kategori_map()
    return [pengajuan_out(d, kmap) for d in docs]


@router.get("/admin/pengajuan/{pengajuan_id}", response_model=PengajuanOut)
async def detail_pengajuan(pengajuan_id: str, admin: dict = Depends(admin_only)):
    """Opening the detail is the review step (UC-11) that UC-12 requires before approval."""
    doc = await db.pengajuan.find_one_and_update({"id": pengajuan_id}, {"$set": {"ditinjau": True}},
                                                 projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    if not doc:
        raise HTTPException(404, "Pengajuan tidak ditemukan")
    return pengajuan_out(doc, await kategori_map())


@router.post("/admin/pengajuan/{pengajuan_id}/setujui", response_model=PengajuanOut)
async def setujui(pengajuan_id: str, admin: dict = Depends(admin_only)):
    doc = await db.pengajuan.find_one({"id": pengajuan_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Pengajuan tidak ditemukan")
    if doc["status"] != "menunggu":
        raise HTTPException(409, f"Pengajuan sudah {doc['status']}")
    if not doc.get("ditinjau"):
        raise HTTPException(409, "Tinjau detail pengajuan terlebih dahulu sebelum menyetujui")
    if parse_dt(doc["tanggal_mulai"]) <= now_utc():
        raise HTTPException(409, "Tanggal event sudah lewat, pengajuan tidak dapat disetujui")
    event_id = new_id()
    claimed = await db.pengajuan.find_one_and_update(
        {"id": pengajuan_id, "status": "menunggu", "ditinjau": True},
        {"$set": {"status": "disetujui", "status_persetujuan": iso_utc(), "id_event": event_id}},
        projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    if not claimed:
        raise HTTPException(409, "Pengajuan sudah diproses oleh admin lain")
    try:
        await db.events.insert_one({
            "id": event_id, "id_pengajuan": pengajuan_id, "id_panitia": doc["id_panitia"],
            "nama_organisasi": doc["nama_organisasi"], "nama_event": doc["nama_event_diajukan"],
            **{k: doc[k] for k in EVENT_FIELDS}, "terdaftar": 0,
            "checkin_kode": random_code(6), "checkout_kode": random_code(6), "created_at": iso_utc()})
    except Exception:
        logger.exception("Publishing event for pengajuan %s failed", pengajuan_id)
        await db.pengajuan.update_one({"id": pengajuan_id}, {"$set": {"status": "menunggu", "status_persetujuan": None, "id_event": None}})
        raise HTTPException(500, "Proses persetujuan gagal, status pengajuan tidak berubah")
    uid = await _panitia_user(doc["id_panitia"])
    if uid:
        await notify(uid, "Pengajuan disetujui", f"{doc['nama_event_diajukan']} disetujui dan sudah tampil di kalender.",
                     "/panitia/event")
    return pengajuan_out(claimed, await kategori_map())


@router.post("/admin/pengajuan/{pengajuan_id}/tolak", response_model=PengajuanOut)
async def tolak(pengajuan_id: str, body: TolakIn, admin: dict = Depends(admin_only)):
    doc = await db.pengajuan.find_one_and_update(
        {"id": pengajuan_id, "status": "menunggu"},
        {"$set": {"status": "ditolak", "alasan_penolakan": body.alasan, "status_penolakan": iso_utc(), "ditinjau": True}},
        projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    if not doc:
        exists = await db.pengajuan.find_one({"id": pengajuan_id}, {"_id": 0, "status": 1})
        if not exists:
            raise HTTPException(404, "Pengajuan tidak ditemukan")
        raise HTTPException(409, f"Pengajuan sudah {exists['status']}")
    uid = await _panitia_user(doc["id_panitia"])
    if uid:
        await notify(uid, "Pengajuan ditolak", f"{doc['nama_event_diajukan']} ditolak: {body.alasan}", "/panitia/pengajuan")
    return pengajuan_out(doc, await kategori_map())


# ---- Role requests (UC-15) ----------------------------------------------------------------------

@router.get("/admin/role-requests", response_model=list[RoleRequest])
async def list_role_requests(status: Literal["menunggu", "disetujui", "ditolak"] | None = None,
                             admin: dict = Depends(admin_only)):
    filt = {"status": status} if status else {}
    docs = await db.role_requests.find(filt, {"_id": 0}).sort("created_at", -1).to_list(500)
    return [RoleRequest(**d) for d in docs]


@router.post("/admin/role-requests/{request_id}/setujui", response_model=RoleRequest)
async def setujui_role(request_id: str, body: RoleDecisionIn, admin: dict = Depends(admin_only)):
    req = await db.role_requests.find_one({"id": request_id}, {"_id": 0})
    if not req:
        raise HTTPException(404, "Permintaan role tidak ditemukan")
    if req["user_id"] == admin["user_id"]:
        raise HTTPException(403, "Admin tidak dapat menyetujui permintaannya sendiri")
    if req["status"] != "menunggu":
        raise HTTPException(409, f"Permintaan sudah {req['status']}")
    target = await db.users.find_one({"user_id": req["user_id"], **IN_ENV}, {"_id": 0})
    if not target:
        raise HTTPException(404, "Data pengguna tidak ditemukan")
    claimed = await db.role_requests.find_one_and_update(
        {"id": request_id, "status": "menunggu"},
        {"$set": {"status": "disetujui", "catatan_admin": (body.catatan or "").strip() or None, "reviewed_at": iso_utc()}},
        projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    if not claimed:
        raise HTTPException(409, "Permintaan sudah diproses")
    if RANK[effective_role(target.get("role"))] < RANK["panitia"]:
        await db.users.update_one({"user_id": req["user_id"]}, {"$set": {"role": "panitia"}})
    await db.panitia.update_one(
        {"user_id": req["user_id"]},
        {"$set": {"nama_organisasi": req["nama_organisasi"], "kontak": req["kontak"]},
         "$setOnInsert": {"id": new_id(), "user_id": req["user_id"], "created_at": iso_utc()}}, upsert=True)
    await notify(req["user_id"], "Role panitia disetujui",
                 f"Anda kini dapat mengajukan event atas nama {req['nama_organisasi']}.", "/panitia/pengajuan")
    return RoleRequest(**claimed)


@router.post("/admin/role-requests/{request_id}/tolak", response_model=RoleRequest)
async def tolak_role(request_id: str, body: RoleDecisionIn, admin: dict = Depends(admin_only)):
    claimed = await db.role_requests.find_one_and_update(
        {"id": request_id, "status": "menunggu"},
        {"$set": {"status": "ditolak", "catatan_admin": (body.catatan or "").strip() or None, "reviewed_at": iso_utc()}},
        projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    if not claimed:
        if not await db.role_requests.find_one({"id": request_id}):
            raise HTTPException(404, "Permintaan role tidak ditemukan")
        raise HTTPException(409, "Permintaan sudah diproses")
    catatan = f" Catatan: {claimed['catatan_admin']}" if claimed.get("catatan_admin") else ""
    await notify(claimed["user_id"], "Permintaan role ditolak", f"Permintaan role panitia Anda ditolak.{catatan}", "/profil")
    return RoleRequest(**claimed)


# ---- Rekapitulasi (UC-16) ----------------------------------------------------------------------

def _pct(a: int, b: int) -> float:
    return round(a * 100 / b, 1) if b else 0.0


@router.get("/admin/rekap", response_model=RekapOut)
async def rekap(dari: str | None = Query(None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
                sampai: str | None = Query(None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
                kategori: str | None = None, admin: dict = Depends(admin_only)):
    from datetime import date, timedelta
    filt: dict = {}
    rng: dict = {}
    if dari:
        rng["$gte"] = dari
    if sampai:
        rng["$lt"] = (date.fromisoformat(sampai) + timedelta(days=1)).isoformat()
    if rng:
        filt["tanggal_mulai"] = rng
    if kategori:
        filt["id_kategori"] = kategori
    kmap = await kategori_map()
    events = await db.events.find(filt, {"_id": 0}).sort("tanggal_mulai", -1).to_list(2000)
    ids = [e["id"] for e in events]
    pendaftar = {r["_id"]: r["n"] async for r in db.pendaftaran.aggregate([
        {"$match": {"id_event": {"$in": ids}}}, {"$group": {"_id": "$id_event", "n": {"$sum": 1}}}])}
    stats: dict[str, dict[str, int]] = {}
    async for r in db.kehadiran.aggregate([
            {"$match": {"id_event": {"$in": ids}, "status_hadir": {"$in": ["check_in", "hadir"]}}},
            {"$group": {"_id": {"e": "$id_event", "s": "$status_hadir"}, "n": {"$sum": 1}}}]):
        stats.setdefault(r["_id"]["e"], {})[r["_id"]["s"]] = r["n"]
    per_event: list[RekapEvent] = []
    per_kat: dict[str, RekapKategori] = {}
    for e in events:
        n = pendaftar.get(e["id"], 0)
        s = stats.get(e["id"], {})
        hadir = s.get("hadir", 0)
        check_in = hadir + s.get("check_in", 0)
        kname = kmap.get(e["id_kategori"], "Umum")
        per_event.append(RekapEvent(id=e["id"], nama_event=e["nama_event"], kategori=kname,
                                    nama_organisasi=e["nama_organisasi"], tanggal_mulai=e["tanggal_mulai"], kuota=e["kuota"],
                                    pendaftar=n, check_in=check_in, hadir=hadir, tingkat_kehadiran=_pct(hadir, n)))
        k = per_kat.setdefault(kname, RekapKategori(kategori=kname, jumlah_event=0, pendaftar=0, hadir=0))
        k.jumlah_event += 1
        k.pendaftar += n
        k.hadir += hadir
    total_n = sum(x.pendaftar for x in per_event)
    total_h = sum(x.hadir for x in per_event)
    total_k = sum(x.kuota for x in per_event)
    ringkasan = RekapRingkasan(jumlah_event=len(per_event), total_kuota=total_k, total_pendaftar=total_n,
                               total_check_in=sum(x.check_in for x in per_event), total_hadir=total_h,
                               tingkat_kehadiran=_pct(total_h, total_n), keterisian_kuota=_pct(total_n, total_k))
    return RekapOut(dari=dari, sampai=sampai, id_kategori=kategori, ringkasan=ringkasan, per_event=per_event,
                    per_kategori=sorted(per_kat.values(), key=lambda k: -k.pendaftar))


# ---- Users page (roles) ------------------------------------------------------------------------

@router.get("/users", response_model=UsersPage)
async def list_users(admin: dict = Depends(admin_only)):
    people = await db.users.find(IN_ENV, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return UsersPage(roles=[r for r in ROLES if RANK[r] <= RANK[admin["role"]]],
                     users=[UserRow(**{k: p.get(k) for k in ("user_id", "email", "nama", "nim", "created_at")},
                                    role=effective_role(p.get("role"))) for p in people])


@router.patch("/users/{user_id}/role", response_model=RoleOut)
async def set_role(user_id: str, body: RoleIn, admin: dict = Depends(admin_only)):
    if body.role not in ROLES or RANK[body.role] > RANK[admin["role"]]:
        raise HTTPException(status_code=403, detail="Not allowed")
    target = await db.users.find_one({"user_id": user_id, **IN_ENV}, {"_id": 0})
    if target is None:
        raise HTTPException(status_code=404, detail="Not found")
    if (effective_role(target.get("role")) == "admin" and body.role != "admin"
            and await db.users.count_documents({"role": "admin", **IN_ENV}) <= 1):
        raise HTTPException(status_code=409, detail="Keep at least one admin")
    await db.users.update_one({"user_id": user_id}, {"$set": {"role": body.role, "env": target.get("env") or ENV}})
    return RoleOut(user_id=user_id, role=body.role)
