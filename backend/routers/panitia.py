"""Panitia Event: UC-07 propose, UC-08 manage own events, venue QR, UC-09 attendance issues."""

import re

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.authz import require_organizer, require_panitia_only
from lib.db import db
from lib.services import event_out, get_event, kategori_map, pendaftaran_list_out, pengajuan_out
from lib.util import iso_utc, new_id, now_utc, parse_dt  # noqa: F401
from models.event import EventInput, EventOut, EventQr, PengajuanOut
from models.registration import PenangananIn, PendaftaranOut
from routers.attendance import qr_payload

router = APIRouter(prefix="/panitia")


async def _check_kategori(id_kategori: str) -> None:
    if not await db.kategori.find_one({"id": id_kategori}):
        raise HTTPException(422, "Kategori tidak ditemukan")


@router.post("/pengajuan", response_model=PengajuanOut, status_code=201)
async def ajukan_event(body: EventInput, member: dict = Depends(require_panitia_only)):
    await _check_kategori(body.id_kategori)
    if parse_dt(body.tanggal_mulai) <= now_utc():
        raise HTTPException(422, "Tanggal mulai event harus di masa mendatang")
    p = member["panitia"]
    data = body.model_dump()
    doc = {"id": new_id(), "id_panitia": p["id"], "nama_organisasi": p["nama_organisasi"], "kontak_panitia": p["kontak"],
           "nama_event_diajukan": data.pop("nama_event"), **data, "status": "menunggu", "ditinjau": False,
           "status_persetujuan": None, "status_penolakan": None, "alasan_penolakan": None, "id_event": None,
           "created_at": iso_utc()}
    await db.pengajuan.insert_one(doc.copy())
    return pengajuan_out(doc, await kategori_map())


@router.get("/pengajuan", response_model=list[PengajuanOut])
async def my_pengajuan(member: dict = Depends(require_panitia_only)):
    docs = await db.pengajuan.find({"id_panitia": member["panitia"]["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    kmap = await kategori_map()
    return [pengajuan_out(d, kmap) for d in docs]


@router.get("/events", response_model=list[EventOut])
async def my_events(member: dict = Depends(require_organizer)):
    docs = await db.events.find(member["event_scope"], {"_id": 0}).sort("tanggal_mulai", -1).to_list(500)
    kmap = await kategori_map()
    return [event_out(d, kmap) for d in docs]


@router.get("/events/{event_id}", response_model=EventOut)
async def my_event(event_id: str, member: dict = Depends(require_organizer)):
    return event_out(await get_event(event_id, member["event_scope"]), await kategori_map())


@router.put("/events/{event_id}", response_model=EventOut)
async def update_event(event_id: str, body: EventInput, member: dict = Depends(require_organizer)):
    ev = await get_event(event_id, member["event_scope"])
    await _check_kategori(body.id_kategori)
    if body.kuota < ev.get("terdaftar", 0):
        raise HTTPException(422, f"Kuota tidak boleh kurang dari jumlah pendaftar ({ev.get('terdaftar', 0)})")
    res = await db.events.update_one({"id": event_id, **member["event_scope"]},
                                     {"$set": {**body.model_dump(), "updated_at": iso_utc()}})
    if res.matched_count == 0:
        raise HTTPException(404, "Event tidak ditemukan")
    return event_out(await get_event(event_id, member["event_scope"]), await kategori_map())


@router.get("/events/{event_id}/qr", response_model=EventQr)
async def event_qr(event_id: str, member: dict = Depends(require_organizer)):
    ev = await get_event(event_id, member["event_scope"])
    return EventQr(id_event=ev["id"], nama_event=ev["nama_event"], checkin_kode=ev["checkin_kode"],
                   checkout_kode=ev["checkout_kode"], checkin_payload=qr_payload(ev["id"], "checkin", ev["checkin_kode"]),
                   checkout_payload=qr_payload(ev["id"], "checkout", ev["checkout_kode"]),
                   **{k: ev[k] for k in ("checkin_mulai", "checkin_selesai", "checkout_mulai", "checkout_selesai")})


@router.get("/events/{event_id}/peserta", response_model=list[PendaftaranOut])
async def peserta(event_id: str, q: str | None = Query(None, max_length=80), member: dict = Depends(require_organizer)):
    await get_event(event_id, member["event_scope"])
    filt: dict = {"id_event": event_id}
    if q and q.strip():
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        filt["$or"] = [{"nama": rx}, {"nim": rx}, {"kode_tiket": rx}]
    docs = await db.pendaftaran.find(filt, {"_id": 0}).sort("tanggal_daftar", 1).to_list(2000)
    return await pendaftaran_list_out(docs, with_event=False)


@router.post("/events/{event_id}/peserta/{pendaftaran_id}/penanganan", response_model=PendaftaranOut)
async def tangani_kendala(event_id: str, pendaftaran_id: str, body: PenangananIn,
                          member: dict = Depends(require_organizer)):
    """UC-09: panitia verifies the participant and records a manual check-in/out or a note."""
    await get_event(event_id, member["event_scope"])
    reg = await db.pendaftaran.find_one({"id": pendaftaran_id, "id_event": event_id}, {"_id": 0})
    if not reg:
        raise HTTPException(404, "Peserta tidak ditemukan pada event ini")
    hadir = await db.kehadiran.find_one({"id_pendaftaran": pendaftaran_id}, {"_id": 0})
    if not hadir:
        hadir = {"id": new_id(), "id_pendaftaran": pendaftaran_id, "id_event": event_id, "id_mahasiswa": reg["id_mahasiswa"],
                 "waktu_check_in": None, "waktu_check_out": None, "status_hadir": "belum", "penanganan": []}
        await db.kehadiran.insert_one(hadir.copy())
    now = iso_utc()
    updates: dict = {}
    if body.tindakan == "check_in":
        if hadir.get("waktu_check_in"):
            raise HTTPException(409, "Peserta sudah tercatat check-in")
        updates = {"waktu_check_in": now, "status_hadir": "check_in"}
    elif body.tindakan == "check_out":
        if not hadir.get("waktu_check_in"):
            raise HTTPException(409, "Catat check-in peserta terlebih dahulu")
        if hadir.get("waktu_check_out"):
            raise HTTPException(409, "Peserta sudah tercatat check-out")
        updates = {"waktu_check_out": now, "status_hadir": "hadir"}
    log = {"waktu": now, "oleh": member.get("nama") or member.get("email") or "Panitia",
           "tindakan": body.tindakan, "catatan": body.catatan.strip()}
    update: dict = {"$push": {"penanganan": log}}
    if updates:
        update["$set"] = updates
    await db.kehadiran.update_one({"id_pendaftaran": pendaftaran_id}, update)
    return (await pendaftaran_list_out([reg], with_event=False))[0]
