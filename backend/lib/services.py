"""Serialization + lookups shared by routers (kept out of routers to avoid duplication)."""

from fastapi import HTTPException

from lib.db import db
from lib.util import now_utc, parse_dt
from models.event import EventOut, PengajuanOut
from models.registration import KehadiranOut, PendaftaranOut


async def kategori_map() -> dict[str, str]:
    return {k["id"]: k["nama_kategori"] async for k in db.kategori.find({}, {"_id": 0})}


def status_pendaftaran(doc: dict) -> str:
    if parse_dt(doc["tanggal_selesai"]) < now_utc():
        return "selesai"
    if doc.get("terdaftar", 0) >= doc["kuota"]:
        return "penuh"
    return "dibuka"


def event_out(doc: dict, kmap: dict[str, str]) -> EventOut:
    terdaftar = doc.get("terdaftar", 0)
    return EventOut(
        **{k: doc[k] for k in EventOut.model_fields if k in doc and k not in ("kategori", "terdaftar", "sisa_kuota", "status_pendaftaran")},
        kategori=kmap.get(doc["id_kategori"], "Umum"),
        terdaftar=terdaftar,
        sisa_kuota=max(doc["kuota"] - terdaftar, 0),
        status_pendaftaran=status_pendaftaran(doc),
    )


def pengajuan_out(doc: dict, kmap: dict[str, str]) -> PengajuanOut:
    return PengajuanOut(**{k: v for k, v in doc.items() if k in PengajuanOut.model_fields and k != "kategori"},
                        kategori=kmap.get(doc["id_kategori"], "Umum"))


async def get_event(event_id: str, scope: dict | None = None) -> dict:
    doc = await db.events.find_one({"id": event_id, **(scope or {})}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Event tidak ditemukan")
    return doc


def kehadiran_out(doc: dict | None) -> KehadiranOut:
    if not doc:
        return KehadiranOut(id="", status_hadir="belum")
    return KehadiranOut(**{k: doc.get(k) for k in ("id", "waktu_check_in", "waktu_check_out", "status_hadir")},
                        penanganan=doc.get("penanganan", []))


async def pendaftaran_list_out(docs: list[dict], with_event: bool) -> list[PendaftaranOut]:
    """Batch-joins kehadiran, sertifikat and (optionally) event for a page of registrations."""
    ids = [d["id"] for d in docs]
    hadir = {k["id_pendaftaran"]: k async for k in db.kehadiran.find({"id_pendaftaran": {"$in": ids}}, {"_id": 0})}
    certs = {s["id_pendaftaran"]: s["id"] async for s in db.sertifikat.find({"id_pendaftaran": {"$in": ids}}, {"_id": 0, "id": 1, "id_pendaftaran": 1})}
    events: dict[str, EventOut] = {}
    if with_event:
        kmap = await kategori_map()
        event_ids = list({d["id_event"] for d in docs})
        events = {e["id"]: event_out(e, kmap) async for e in db.events.find({"id": {"$in": event_ids}}, {"_id": 0})}
    out = []
    for d in docs:
        out.append(PendaftaranOut(
            **{k: d.get(k) for k in ("id", "id_event", "id_mahasiswa", "nama", "nim", "email", "program_studi",
                                     "no_hp", "kode_tiket", "tanggal_daftar")},
            kehadiran=kehadiran_out(hadir.get(d["id"])),
            event=events.get(d["id_event"]),
            sertifikat_id=certs.get(d["id"]),
        ))
    return out
