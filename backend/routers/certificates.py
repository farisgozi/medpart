"""UC-10 Membuat E-Sertifikat, UC-14 Mengirim E-Sertifikat, student certificates and public verification."""

import logging
import uuid
from datetime import timedelta
from html import escape
from io import BytesIO
from typing import Literal

import requests
from fastapi import APIRouter, Depends, File, HTTPException, Request, Response, UploadFile
from PIL import Image
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from pypdf import PdfReader
from starlette.concurrency import run_in_threadpool

from emailer import email_layout, send_batched
from lib.authz import current_member, require_organizer
from lib.db import db
from lib.pdf_cert import render_certificate
from lib.services import get_event
from lib.util import (acronym, iso_utc, new_id, notify, now_utc, parse_dt, public_base_url, random_code,
                      tanggal_id)
from models.certificate import (DistribusiOut, DistribusiRow, DraftIn, DraftOut, KirimOut, SertifikatOut,
                                SertifikatRingkas, VerifikasiOut)
from storage import APP_NAME, get_object, put_object

logger = logging.getLogger(__name__)
router = APIRouter()

MAX_BYTES = 5 * 1024 * 1024
IMAGE_TYPES = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg"}
TEMPLATE_TYPES = {**IMAGE_TYPES, "pdf": "application/pdf"}
SEND_COOLDOWN = timedelta(seconds=60)


def _draft_out(doc: dict) -> DraftOut:
    return DraftOut(**{k: doc.get(k) for k in DraftOut.model_fields})


async def _load_file(file_id: str | None) -> tuple[bytes, str] | None:
    if not file_id:
        return None
    rec = await db.files.find_one({"id": file_id, "is_deleted": False}, {"_id": 0})
    if not rec:
        return None
    try:
        data, _ = await run_in_threadpool(get_object, rec["storage_path"])
    except (requests.RequestException, RuntimeError) as exc:
        logger.warning("Storage read failed for %s: %s", file_id, exc)
        raise HTTPException(503, "Berkas desain sementara tidak dapat dibaca, coba lagi")
    return data, rec["content_type"]


async def _render(draft: dict | None, ev: dict, nama: str, no_unik: str, verify_url: str) -> bytes:
    draft = draft or {}
    tpl = await _load_file(draft.get("desain_template"))
    sig = await _load_file(draft.get("ttd_gambar"))
    data = {
        "judul": draft.get("judul_sertifikat") or "E-Sertifikat",
        "nama": nama,
        "isi": draft.get("isi_sertifikat") or "atas kehadirannya sebagai peserta",
        "event": ev["nama_event"],
        "subline": f"{tanggal_id(ev['tanggal_mulai'])} · {ev['lokasi_kampus']}, {ev['nama_ruangan']} · "
                   f"Diselenggarakan oleh {ev['nama_organisasi']}",
        "verify_url": verify_url,
        "penandatangan": draft.get("tanda_tangan") or ev["nama_organisasi"],
        "jabatan": draft.get("jabatan") or "Panitia Event",
        "no_unik": no_unik,
    }
    template = (tpl[0], "pdf" if tpl[1] == "application/pdf" else "image") if tpl else None
    return await run_in_threadpool(render_certificate, data, template, sig[0] if sig else None)


def _pdf_response(pdf: bytes, filename: str) -> Response:
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


# ---- Panitia: draft (UC-10) -----------------------------------------------------------------

@router.get("/panitia/events/{event_id}/sertifikat", response_model=DistribusiOut)
async def distribusi(event_id: str, member: dict = Depends(require_organizer)):
    ev = await get_event(event_id, member["event_scope"])
    draft = await db.draft_sertifikat.find_one({"id_event": event_id}, {"_id": 0})
    hadir = await db.kehadiran.find({"id_event": event_id, "status_hadir": "hadir"}, {"_id": 0}).to_list(5000)
    reg_ids = [h["id_pendaftaran"] for h in hadir]
    regs = {r["id"]: r async for r in db.pendaftaran.find({"id": {"$in": reg_ids}}, {"_id": 0})}
    certs = {s["id_pendaftaran"]: s async for s in db.sertifikat.find({"id_pendaftaran": {"$in": reg_ids}}, {"_id": 0})}
    rows = []
    for h in hadir:
        r = regs.get(h["id_pendaftaran"])
        if not r:
            continue
        s = certs.get(r["id"])
        rows.append(DistribusiRow(
            pendaftaran_id=r["id"], nama=r["nama"], nim=r["nim"], email=r.get("email"), status_hadir=h["status_hadir"],
            waktu_check_in=h.get("waktu_check_in"), waktu_check_out=h.get("waktu_check_out"),
            sertifikat=SertifikatRingkas(**{k: s[k] for k in SertifikatRingkas.model_fields}) if s else None))
    rows.sort(key=lambda x: x.nama.lower())
    return DistribusiOut(id_event=event_id, nama_event=ev["nama_event"], draft=_draft_out(draft) if draft else None,
                         peserta=rows, jumlah_hadir=len(rows), jumlah_terbit=sum(1 for x in rows if x.sertifikat))


@router.put("/panitia/events/{event_id}/sertifikat/draft", response_model=DraftOut)
async def simpan_draft(event_id: str, body: DraftIn, member: dict = Depends(require_organizer)):
    await get_event(event_id, member["event_scope"])
    doc = await db.draft_sertifikat.find_one_and_update(
        {"id_event": event_id},
        {"$set": {**body.model_dump(), "updated_at": iso_utc()},
         "$setOnInsert": {"id": new_id(), "id_event": event_id, "desain_template": None, "template_nama": None,
                          "template_tipe": None, "ttd_gambar": None, "created_at": iso_utc()}},
        upsert=True, projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    return _draft_out(doc)


async def _store_upload(event_id: str, file: UploadFile, allowed: dict[str, str], member: dict, kind: str) -> dict:
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Ukuran berkas maksimal 5 MB")
    name = file.filename or ""
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    label = "PNG, JPG, atau PDF" if "pdf" in allowed else "PNG atau JPG"
    if ext not in allowed or not data:
        raise HTTPException(422, f"Format file desain tidak sesuai. Gunakan {label}")
    try:
        if ext == "pdf":
            if len(PdfReader(BytesIO(data)).pages) < 1:
                raise ValueError("empty pdf")
        else:
            Image.open(BytesIO(data)).verify()
    except Exception:
        raise HTTPException(422, f"Format file desain tidak sesuai. Berkas {ext.upper()} rusak atau tidak terbaca")
    path = f"{APP_NAME}/sertifikat/{event_id}/{uuid.uuid4()}.{ext}"
    try:
        result = await run_in_threadpool(put_object, path, data, allowed[ext])
    except requests.HTTPError as exc:
        code = exc.response.status_code if exc.response is not None else 502
        msg = {402: "Penyimpanan sedang tidak tersedia (kredit habis)", 403: "Akses penyimpanan dinonaktifkan",
               439: "Kuota penyimpanan penuh"}.get(code, "Gagal mengunggah berkas, coba lagi")
        raise HTTPException(503 if code in (402, 403, 439, 503) else 502, msg)
    except (requests.RequestException, RuntimeError):
        raise HTTPException(503, "Penyimpanan berkas belum siap, coba lagi")
    rec = {"id": new_id(), "owner_id": member["user_id"], "id_event": event_id, "kind": kind,
           "storage_path": result["path"], "original_filename": name, "content_type": allowed[ext],
           "size": result.get("size", len(data)), "is_deleted": False, "created_at": iso_utc()}
    await db.files.insert_one(rec.copy())
    return rec


async def _require_draft(event_id: str) -> dict:
    draft = await db.draft_sertifikat.find_one({"id_event": event_id}, {"_id": 0})
    if not draft:
        raise HTTPException(409, "Simpan data draf sertifikat terlebih dahulu")
    return draft


@router.post("/panitia/events/{event_id}/sertifikat/template", response_model=DraftOut)
async def upload_template(event_id: str, file: UploadFile = File(...), member: dict = Depends(require_organizer)):
    await get_event(event_id, member["event_scope"])
    draft = await _require_draft(event_id)
    rec = await _store_upload(event_id, file, TEMPLATE_TYPES, member, "template")
    if draft.get("desain_template"):
        await db.files.update_one({"id": draft["desain_template"]}, {"$set": {"is_deleted": True}})
    doc = await db.draft_sertifikat.find_one_and_update(
        {"id_event": event_id},
        {"$set": {"desain_template": rec["id"], "template_nama": rec["original_filename"],
                  "template_tipe": "pdf" if rec["content_type"] == "application/pdf" else "image", "updated_at": iso_utc()}},
        projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    return _draft_out(doc)


@router.post("/panitia/events/{event_id}/sertifikat/ttd", response_model=DraftOut)
async def upload_ttd(event_id: str, file: UploadFile = File(...), member: dict = Depends(require_organizer)):
    await get_event(event_id, member["event_scope"])
    draft = await _require_draft(event_id)
    rec = await _store_upload(event_id, file, IMAGE_TYPES, member, "ttd")
    if draft.get("ttd_gambar"):
        await db.files.update_one({"id": draft["ttd_gambar"]}, {"$set": {"is_deleted": True}})
    doc = await db.draft_sertifikat.find_one_and_update(
        {"id_event": event_id}, {"$set": {"ttd_gambar": rec["id"], "updated_at": iso_utc()}},
        projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    return _draft_out(doc)


@router.delete("/panitia/events/{event_id}/sertifikat/{kind}", response_model=DraftOut)
async def remove_file(event_id: str, kind: Literal["template", "ttd"], member: dict = Depends(require_organizer)):
    await get_event(event_id, member["event_scope"])
    draft = await _require_draft(event_id)
    field = "desain_template" if kind == "template" else "ttd_gambar"
    if draft.get(field):
        await db.files.update_one({"id": draft[field]}, {"$set": {"is_deleted": True}})  # soft delete
    extra = {"template_nama": None, "template_tipe": None} if kind == "template" else {}
    doc = await db.draft_sertifikat.find_one_and_update(
        {"id_event": event_id}, {"$set": {field: None, **extra, "updated_at": iso_utc()}},
        projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    return _draft_out(doc)


@router.get("/panitia/events/{event_id}/sertifikat/berkas/{kind}")
async def get_file(event_id: str, kind: Literal["template", "ttd"], member: dict = Depends(require_organizer)):
    await get_event(event_id, member["event_scope"])
    draft = await _require_draft(event_id)
    loaded = await _load_file(draft.get("desain_template" if kind == "template" else "ttd_gambar"))
    if not loaded:
        raise HTTPException(404, "Berkas belum diunggah")
    return Response(content=loaded[0], media_type=loaded[1], headers={"Cache-Control": "private, max-age=600"})


@router.get("/panitia/events/{event_id}/sertifikat/preview")
async def preview(event_id: str, request: Request, member: dict = Depends(require_organizer)):
    ev = await get_event(event_id, member["event_scope"])
    draft = await _require_draft(event_id)
    pdf = await _render(draft, ev, "Nama Peserta", f"MP/{parse_dt(ev['tanggal_mulai']).year}/{acronym(ev['nama_event'])}/0000",
                        f"{public_base_url(request) or 'https://medpart.app'}/verifikasi/CONTOH")
    return _pdf_response(pdf, "pratinjau-sertifikat.pdf")


# ---- Panitia/Admin: kirim (UC-14) --------------------------------------------------------------

@router.post("/panitia/events/{event_id}/sertifikat/kirim", response_model=KirimOut)
async def kirim(event_id: str, request: Request, member: dict = Depends(require_organizer)):
    ev = await get_event(event_id, member["event_scope"])
    draft = await db.draft_sertifikat.find_one({"id_event": event_id}, {"_id": 0})
    if not draft:
        raise HTTPException(409, "Draf sertifikat belum tersedia. Buat draf e-sertifikat terlebih dahulu")
    hadir = await db.kehadiran.find({"id_event": event_id, "status_hadir": "hadir"}, {"_id": 0}).to_list(5000)
    if not hadir:
        raise HTTPException(409, "Belum ada peserta berstatus Hadir pada event ini")
    cutoff = iso_utc(now_utc() - SEND_COOLDOWN)
    claimed = await db.draft_sertifikat.find_one_and_update(
        {"id_event": event_id, "$or": [{"last_kirim_at": None}, {"last_kirim_at": {"$lt": cutoff}}]},
        {"$set": {"last_kirim_at": iso_utc()}})
    if not claimed:
        raise HTTPException(429, "Sertifikat baru saja dikirim. Tunggu 1 menit sebelum mengirim ulang")

    regs = {r["id"]: r async for r in db.pendaftaran.find({"id": {"$in": [h["id_pendaftaran"] for h in hadir]}}, {"_id": 0})}
    year = parse_dt(ev["tanggal_mulai"]).year
    acr = acronym(ev["nama_event"])
    baru = 0
    for h in hadir:
        r = regs.get(h["id_pendaftaran"])
        if not r or await db.sertifikat.find_one({"id_pendaftaran": r["id"]}, {"_id": 1}):
            continue
        seq = r["kode_tiket"].rsplit("-", 1)[-1]
        doc = {"id": new_id(), "id_pendaftaran": r["id"], "id_draft": draft["id"], "id_event": event_id,
               "id_mahasiswa": r["id_mahasiswa"], "nama_peserta": r["nama"], "email": r.get("email"),
               "no_unik": f"MP/{year}/{acr}/{seq}", "qr_verifikasi": random_code(10), "tanggal_terbit": iso_utc(),
               "status_pengiriman": "terkirim", "email_terkirim": False}
        try:
            await db.sertifikat.insert_one(doc.copy())
        except DuplicateKeyError:
            continue
        baru += 1
        await notify(r["id_mahasiswa"], "E-sertifikat terbit",
                     f"E-sertifikat {ev['nama_event']} sudah dapat diunduh.", "/sertifikat")

    pending = await db.sertifikat.find({"id_event": event_id, "email_terkirim": False}, {"_id": 0}).to_list(5000)
    base = public_base_url(request)
    nama_event = escape(ev["nama_event"])
    html = email_layout(
        "E-sertifikat Anda sudah terbit",
        [f"Terima kasih telah hadir di <strong>{nama_event}</strong> yang diselenggarakan oleh "
         f"{escape(ev['nama_organisasi'])} pada {escape(tanggal_id(ev['tanggal_mulai']))}.",
         "E-sertifikat Anda kini tersedia di menu <strong>Sertifikat saya</strong> dan dapat diunduh dalam format PDF."],
        "Buka Sertifikat saya", f"{base}/sertifikat" if base else None)
    sent, failed = await send_batched([p.get("email") or "" for p in pending], f"E-sertifikat {ev['nama_event']} - Medpart",
                                      html, key_prefix=f"cert-{event_id}-{claimed.get('last_kirim_at') or 'first'}")
    sent_set, failed_set = set(sent), set(failed)
    for p in pending:
        email = (p.get("email") or "").lower()
        if email in failed_set:
            await db.sertifikat.update_one({"id": p["id"]}, {"$set": {"status_pengiriman": "gagal"}})
        else:  # emailed, or a demo address with no inbox (delivered in-app only)
            await db.sertifikat.update_one({"id": p["id"]}, {"$set": {"status_pengiriman": "terkirim", "email_terkirim": True,
                                                                      "email_dikirim": email in sent_set}})
    pesan = f"{baru} e-sertifikat baru diterbitkan, {len(sent)} email terkirim"
    if failed:
        pesan += f", {len(failed)} email gagal dikirim (sertifikat tetap tersedia di aplikasi, coba kirim ulang)"
    return KirimOut(diterbitkan=baru, email_terkirim=len(sent), email_gagal=len(failed), pesan=pesan)


# ---- Mahasiswa: sertifikat saya ------------------------------------------------------------------

@router.get("/sertifikat/saya", response_model=list[SertifikatOut])
async def my_certificates(member: dict = Depends(current_member)):
    certs = await db.sertifikat.find({"id_mahasiswa": member["user_id"]}, {"_id": 0}).sort("tanggal_terbit", -1).to_list(500)
    event_ids = list({c["id_event"] for c in certs})
    events = {e["id"]: e async for e in db.events.find({"id": {"$in": event_ids}}, {"_id": 0})}
    drafts = {d["id_event"]: d async for d in db.draft_sertifikat.find({"id_event": {"$in": event_ids}}, {"_id": 0})}
    hadir = {h["id_pendaftaran"]: h async for h in db.kehadiran.find({"id_pendaftaran": {"$in": [c["id_pendaftaran"] for c in certs]}}, {"_id": 0})}
    out = []
    for c in certs:
        ev = events.get(c["id_event"])
        if not ev:
            continue
        d = drafts.get(c["id_event"], {})
        h = hadir.get(c["id_pendaftaran"], {})
        out.append(SertifikatOut(
            id=c["id"], id_event=c["id_event"], id_pendaftaran=c["id_pendaftaran"], nama_event=ev["nama_event"],
            nama_organisasi=ev["nama_organisasi"], nama_peserta=c["nama_peserta"], no_unik=c["no_unik"],
            qr_verifikasi=c["qr_verifikasi"], tanggal_terbit=c["tanggal_terbit"],
            status_pengiriman=c.get("status_pengiriman", "terkirim"),
            judul_sertifikat=d.get("judul_sertifikat") or "E-Sertifikat",
            isi_sertifikat=d.get("isi_sertifikat") or "atas kehadirannya sebagai peserta",
            tanda_tangan=d.get("tanda_tangan") or ev["nama_organisasi"], jabatan=d.get("jabatan") or "Panitia Event",
            tanggal_event=ev["tanggal_mulai"], waktu_check_in=h.get("waktu_check_in"), waktu_check_out=h.get("waktu_check_out")))
    return out


@router.get("/sertifikat/{sertifikat_id}/pdf")
async def certificate_pdf(sertifikat_id: str, request: Request, member: dict = Depends(current_member)):
    cert = await db.sertifikat.find_one({"id": sertifikat_id}, {"_id": 0})
    if not cert:
        raise HTTPException(404, "Sertifikat tidak ditemukan")
    ev = await db.events.find_one({"id": cert["id_event"]}, {"_id": 0})
    allowed = cert["id_mahasiswa"] == member["user_id"] or member["role"] == "admin"
    if not allowed and member["role"] == "panitia" and ev:
        p = await db.panitia.find_one({"user_id": member["user_id"]}, {"_id": 0, "id": 1})
        allowed = bool(p and ev["id_panitia"] == p["id"])
    if not allowed or not ev:
        raise HTTPException(404, "Sertifikat tidak ditemukan")
    draft = await db.draft_sertifikat.find_one({"id_event": cert["id_event"]}, {"_id": 0})
    base = public_base_url(request) or "https://medpart.app"
    pdf = await _render(draft, ev, cert["nama_peserta"], cert["no_unik"], f"{base}/verifikasi/{cert['qr_verifikasi']}")
    safe = cert["no_unik"].replace("/", "-")
    return _pdf_response(pdf, f"e-sertifikat-{safe}.pdf")


@router.get("/verifikasi/{kode}", response_model=VerifikasiOut)
async def verifikasi(kode: str):
    cert = await db.sertifikat.find_one({"qr_verifikasi": kode.strip().upper()}, {"_id": 0})
    ev = cert and await db.events.find_one({"id": cert["id_event"]}, {"_id": 0})
    if not cert or not ev:
        return VerifikasiOut(valid=False)
    return VerifikasiOut(valid=True, nama_peserta=cert["nama_peserta"], nama_event=ev["nama_event"],
                         nama_organisasi=ev["nama_organisasi"], no_unik=cert["no_unik"],
                         tanggal_terbit=cert["tanggal_terbit"], tanggal_event=ev["tanggal_mulai"])
