"""Student side of UC-04/05/06: my registrations, digital ticket, QR check-in and check-out."""

from fastapi import APIRouter, Depends, HTTPException
from pymongo import ReturnDocument

from lib.authz import current_member
from lib.db import db
from lib.services import kehadiran_out, pendaftaran_list_out
from lib.util import hhmm, iso_utc, now_utc, parse_dt
from models.registration import PendaftaranOut, ScanIn, ScanOut

router = APIRouter()

QR_PREFIX = "MEDPART"
MODE_TAG = {"checkin": "IN", "checkout": "OUT"}


def qr_payload(event_id: str, mode: str, kode: str) -> str:
    return f"{QR_PREFIX}|{event_id}|{MODE_TAG[mode]}|{kode}"


@router.get("/pendaftaran/saya", response_model=list[PendaftaranOut])
async def my_registrations(member: dict = Depends(current_member)):
    docs = await db.pendaftaran.find({"id_mahasiswa": member["user_id"]}, {"_id": 0}).sort("tanggal_daftar", -1).to_list(200)
    out = await pendaftaran_list_out(docs, with_event=True)
    return sorted(out, key=lambda p: p.event.tanggal_mulai if p.event else "")


@router.get("/pendaftaran/{pendaftaran_id}", response_model=PendaftaranOut)
async def my_ticket(pendaftaran_id: str, member: dict = Depends(current_member)):
    doc = await db.pendaftaran.find_one({"id": pendaftaran_id, "id_mahasiswa": member["user_id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Tiket tidak ditemukan")
    return (await pendaftaran_list_out([doc], with_event=True))[0]


@router.post("/kehadiran/scan", response_model=ScanOut)
async def scan(body: ScanIn, member: dict = Depends(current_member)):
    parts = body.qr.strip().split("|")
    if len(parts) != 4 or parts[0] != QR_PREFIX or parts[2] not in ("IN", "OUT"):
        raise HTTPException(422, "QR tidak valid. Pastikan Anda memindai QR absensi Medpart di lokasi")
    _, event_id, tag, kode = parts
    if tag != MODE_TAG[body.mode]:
        lain = "check-out" if tag == "OUT" else "check-in"
        raise HTTPException(422, f"QR ini untuk {lain}. Gunakan menu yang sesuai")
    ev = await db.events.find_one({"id": event_id}, {"_id": 0})
    expected = ev and (ev["checkin_kode"] if body.mode == "checkin" else ev["checkout_kode"])
    if not ev or kode.strip().upper() != expected:
        raise HTTPException(422, "QR tidak valid atau kode salah. Silakan pindai ulang")
    reg = await db.pendaftaran.find_one({"id_event": event_id, "id_mahasiswa": member["user_id"]}, {"_id": 0})
    if not reg:
        raise HTTPException(409, "Data mahasiswa tidak terdaftar pada event ini")
    now = now_utc()
    start, end = (ev["checkin_mulai"], ev["checkin_selesai"]) if body.mode == "checkin" else (ev["checkout_mulai"], ev["checkout_selesai"])
    label = "check-in" if body.mode == "checkin" else "check-out"
    if not (parse_dt(start) <= now <= parse_dt(end)):
        raise HTTPException(409, f"Waktu {label} tidak sesuai. Jadwal {label}: {hhmm(start)}–{hhmm(end)} WIB")
    hadir = await db.kehadiran.find_one({"id_pendaftaran": reg["id"]}, {"_id": 0})
    if body.mode == "checkin":
        if hadir and hadir.get("waktu_check_in"):
            raise HTTPException(409, f"Anda sudah melakukan check-in pukul {hhmm(hadir['waktu_check_in'])}")
        doc = await db.kehadiran.find_one_and_update(
            {"id_pendaftaran": reg["id"], "waktu_check_in": None},
            {"$set": {"waktu_check_in": iso_utc(now), "status_hadir": "check_in"}},
            projection={"_id": 0}, return_document=ReturnDocument.AFTER)
        if not doc:
            raise HTTPException(409, "Anda sudah melakukan check-in")
        pesan = f"Check-in berhasil pukul {hhmm(doc['waktu_check_in'])}"
    else:
        if not hadir or not hadir.get("waktu_check_in"):
            raise HTTPException(409, "Anda belum melakukan check-in pada event ini")
        if hadir.get("waktu_check_out"):
            raise HTTPException(409, f"Anda sudah melakukan check-out pukul {hhmm(hadir['waktu_check_out'])}")
        doc = await db.kehadiran.find_one_and_update(
            {"id_pendaftaran": reg["id"], "waktu_check_out": None},
            {"$set": {"waktu_check_out": iso_utc(now), "status_hadir": "hadir"}},
            projection={"_id": 0}, return_document=ReturnDocument.AFTER)
        if not doc:
            raise HTTPException(409, "Anda sudah melakukan check-out")
        pesan = f"Check-out berhasil pukul {hhmm(doc['waktu_check_out'])}. Status kehadiran: Hadir"
    return ScanOut(pesan=pesan, kehadiran=kehadiran_out(doc), nama_event=ev["nama_event"])
