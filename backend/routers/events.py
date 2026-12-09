"""UC-01 calendar browsing, UC-02 bookmarks, reminders (Pengingat) and UC-03 registration."""

import re
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from lib.authz import current_member
from lib.db import db
from lib.services import event_out, get_event, kategori_map, pendaftaran_list_out, status_pendaftaran
from lib.util import acronym, iso_utc, new_id, now_utc, parse_dt
from models.event import (BookmarkItem, EventMyStatus, EventOut, FlagOut, Kategori, PengingatIn,
                          PengingatOut)
from models.registration import DaftarIn, PendaftaranOut

router = APIRouter()


@router.get("/kategori", response_model=list[Kategori])
async def list_kategori():
    docs = await db.kategori.find({}, {"_id": 0}).sort("nama_kategori", 1).to_list(100)
    return [Kategori(**d) for d in docs]


@router.get("/events", response_model=list[EventOut])
async def list_events(q: str | None = Query(None, max_length=80), dari: str | None = None, sampai: str | None = None,
                      kategori: str | None = None):
    """Public calendar feed. `dari`/`sampai` are YYYY-MM-DD (campus time); `q` matches the event name."""
    filt: dict = {}
    rng: dict = {}
    try:
        if dari:
            rng["$gte"] = date.fromisoformat(dari).isoformat()
        if sampai:
            rng["$lt"] = (date.fromisoformat(sampai) + timedelta(days=1)).isoformat()
    except ValueError:
        raise HTTPException(422, "Format tanggal harus YYYY-MM-DD")
    if rng:  # stored values are campus-local ISO strings, so a date prefix compares correctly
        filt["tanggal_mulai"] = rng
    if kategori:
        filt["id_kategori"] = kategori
    if q and q.strip():
        filt["nama_event"] = {"$regex": re.escape(q.strip()), "$options": "i"}
    kmap = await kategori_map()
    docs = await db.events.find(filt, {"_id": 0}).sort("tanggal_mulai", 1).to_list(500)
    return [event_out(d, kmap) for d in docs]


@router.get("/events/{event_id}", response_model=EventOut)
async def get_event_detail(event_id: str):
    return event_out(await get_event(event_id), await kategori_map())


@router.get("/events/{event_id}/saya", response_model=EventMyStatus)
async def my_event_status(event_id: str, member: dict = Depends(current_member)):
    await get_event(event_id)
    uid = member["user_id"]
    bm = await db.bookmarks.find_one({"id_mahasiswa": uid, "id_event": event_id})
    rem = await db.pengingat.find_one({"id_mahasiswa": uid, "id_event": event_id}, {"_id": 0})
    reg = await db.pendaftaran.find_one({"id_mahasiswa": uid, "id_event": event_id}, {"_id": 0, "id": 1})
    return EventMyStatus(bookmarked=bool(bm), pengingat=PengingatOut(**rem) if rem else None,
                         pendaftaran_id=reg["id"] if reg else None)


# ---- UC-02 Bookmark ---------------------------------------------------------------------------

@router.post("/events/{event_id}/bookmark", response_model=FlagOut)
async def bookmark(event_id: str, member: dict = Depends(current_member)):
    await get_event(event_id)
    try:
        await db.bookmarks.insert_one({"id": new_id(), "id_mahasiswa": member["user_id"], "id_event": event_id,
                                       "created_at": iso_utc()})
    except DuplicateKeyError:
        pass  # idempotent
    return FlagOut(ok=True, pesan="Event berhasil di-bookmark")


@router.delete("/events/{event_id}/bookmark", response_model=FlagOut)
async def unbookmark(event_id: str, member: dict = Depends(current_member)):
    await db.bookmarks.delete_one({"id_mahasiswa": member["user_id"], "id_event": event_id})
    return FlagOut(ok=True, pesan="Event dihapus dari daftar tersimpan")


@router.get("/bookmarks", response_model=list[BookmarkItem])
async def list_bookmarks(member: dict = Depends(current_member)):
    uid = member["user_id"]
    bms = await db.bookmarks.find({"id_mahasiswa": uid}, {"_id": 0}).sort("created_at", -1).to_list(200)
    ids = [b["id_event"] for b in bms]
    kmap = await kategori_map()
    events = {e["id"]: e async for e in db.events.find({"id": {"$in": ids}}, {"_id": 0})}
    regs = {r["id_event"]: r["id"] async for r in db.pendaftaran.find({"id_mahasiswa": uid, "id_event": {"$in": ids}}, {"_id": 0, "id": 1, "id_event": 1})}
    rems = {r["id_event"] async for r in db.pengingat.find({"id_mahasiswa": uid, "id_event": {"$in": ids}, "terkirim": False}, {"_id": 0, "id_event": 1})}
    return [BookmarkItem(id_event=b["id_event"], created_at=b["created_at"], event=event_out(events[b["id_event"]], kmap),
                         pendaftaran_id=regs.get(b["id_event"]), pengingat_aktif=b["id_event"] in rems)
            for b in bms if b["id_event"] in events]


# ---- Pengingat ------------------------------------------------------------------------------

@router.put("/events/{event_id}/pengingat", response_model=PengingatOut)
async def set_pengingat(event_id: str, body: PengingatIn, member: dict = Depends(current_member)):
    ev = await get_event(event_id)
    waktu = parse_dt(ev["tanggal_mulai"]) - timedelta(minutes=body.menit_sebelum)
    if waktu <= now_utc():
        raise HTTPException(409, "Waktu pengingat sudah lewat, pilih waktu yang lebih dekat dengan event")
    doc = await db.pengingat.find_one_and_update(
        {"id_mahasiswa": member["user_id"], "id_event": event_id},
        {"$set": {"waktu_ingat": iso_utc(waktu), "menit_sebelum": body.menit_sebelum, "terkirim": False},
         "$setOnInsert": {"id": new_id(), "id_mahasiswa": member["user_id"], "id_event": event_id, "created_at": iso_utc()}},
        upsert=True, projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    return PengingatOut(**doc)


@router.delete("/events/{event_id}/pengingat", response_model=FlagOut)
async def delete_pengingat(event_id: str, member: dict = Depends(current_member)):
    await db.pengingat.delete_one({"id_mahasiswa": member["user_id"], "id_event": event_id})
    return FlagOut(ok=True, pesan="Pengingat dinonaktifkan")


# ---- UC-03 Mendaftar Event ----------------------------------------------------------------------

@router.post("/events/{event_id}/daftar", response_model=PendaftaranOut, status_code=201)
async def daftar_event(event_id: str, body: DaftarIn, member: dict = Depends(current_member)):
    ev = await get_event(event_id)
    uid = member["user_id"]
    if status_pendaftaran(ev) == "selesai":
        raise HTTPException(409, "Pendaftaran tidak dapat dilakukan: event sudah berakhir")
    if await db.pendaftaran.find_one({"id_event": event_id, "$or": [{"id_mahasiswa": uid}, {"nim": body.nim}]}):
        raise HTTPException(409, "Mahasiswa telah mendaftar pada event ini (satu NIM hanya bisa mendaftar sekali)")
    owner = await db.users.find_one({"nim": body.nim, "user_id": {"$ne": uid}}, {"_id": 0, "user_id": 1})
    if owner:
        raise HTTPException(409, "NIM sudah digunakan oleh akun lain")
    # Atomic quota claim: only increments while seats remain.
    claimed = await db.events.find_one_and_update(
        {"id": event_id, "$expr": {"$lt": [{"$ifNull": ["$terdaftar", 0]}, "$kuota"]}},
        {"$inc": {"terdaftar": 1}}, projection={"_id": 0, "terdaftar": 1}, return_document=ReturnDocument.AFTER)
    if not claimed:
        raise HTTPException(409, "Pendaftaran tidak dapat dilakukan: kuota event sudah penuh")
    doc = {"id": new_id(), "id_event": event_id, "id_mahasiswa": uid, "nama": body.nama, "nim": body.nim,
           "email": member.get("email"), "program_studi": body.program_studi, "no_hp": body.no_hp,
           "kode_tiket": f"MP-{acronym(ev['nama_event'])}-{claimed['terdaftar']:04d}", "tanggal_daftar": iso_utc()}
    try:
        await db.pendaftaran.insert_one(doc.copy())
    except DuplicateKeyError:
        await db.events.update_one({"id": event_id}, {"$inc": {"terdaftar": -1}})
        raise HTTPException(409, "Mahasiswa telah mendaftar pada event ini (satu NIM hanya bisa mendaftar sekali)")
    await db.kehadiran.insert_one({"id": new_id(), "id_pendaftaran": doc["id"], "id_event": event_id, "id_mahasiswa": uid,
                                   "waktu_check_in": None, "waktu_check_out": None, "status_hadir": "belum", "penanganan": []})
    # Fill the profile on first registration so the next form is prefilled.
    profile: dict = {}
    if not member.get("nama"):
        profile["nama"] = body.nama
    if not member.get("nim"):
        profile["nim"] = body.nim
    if not member.get("program_studi"):
        profile["program_studi"] = body.program_studi
    if profile:
        try:
            await db.users.update_one({"user_id": uid}, {"$set": profile})
        except DuplicateKeyError:
            pass
    return (await pendaftaran_list_out([doc], with_event=True))[0]
