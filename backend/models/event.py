"""Kategori, Event and PengajuanEvent models (UC-01, UC-07, UC-08, UC-11..13)."""

from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from lib.util import iso_local, parse_dt


class Kategori(BaseModel):
    id: str
    nama_kategori: str
    deskripsi: str | None = None


class EventInput(BaseModel):
    """What a panitia proposes (UC-07) or edits (UC-08). Datetimes are ISO strings (campus local time if naive)."""
    nama_event: str = Field(min_length=3, max_length=120)
    deskripsi: str = Field(min_length=10, max_length=2000)
    id_kategori: str = Field(min_length=1)
    tanggal_mulai: str
    tanggal_selesai: str
    lokasi_kampus: str = Field(min_length=2, max_length=120)
    gedung: str = Field(min_length=1, max_length=60)
    lantai: str = Field(min_length=1, max_length=20)
    nama_ruangan: str = Field(min_length=1, max_length=60)
    kuota: int = Field(ge=1, le=10000)
    checkin_mulai: str
    checkin_selesai: str
    checkout_mulai: str
    checkout_selesai: str

    @field_validator("nama_event", "deskripsi", "lokasi_kampus", "gedung", "lantai", "nama_ruangan")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Wajib diisi")
        return v

    @field_validator("tanggal_mulai", "tanggal_selesai", "checkin_mulai", "checkin_selesai",
                     "checkout_mulai", "checkout_selesai")
    @classmethod
    def _dt(cls, v: str) -> str:
        try:
            return iso_local(parse_dt(v))
        except ValueError:
            raise ValueError("Format tanggal/waktu tidak valid")

    @model_validator(mode="after")
    def _order(self):
        if parse_dt(self.tanggal_selesai) <= parse_dt(self.tanggal_mulai):
            raise ValueError("Waktu selesai event harus setelah waktu mulai")
        if parse_dt(self.checkin_selesai) <= parse_dt(self.checkin_mulai):
            raise ValueError("Akhir jendela check-in harus setelah awalnya")
        if parse_dt(self.checkout_selesai) <= parse_dt(self.checkout_mulai):
            raise ValueError("Akhir jendela check-out harus setelah awalnya")
        if parse_dt(self.checkout_mulai) < parse_dt(self.checkin_mulai):
            raise ValueError("Jendela check-out harus dimulai setelah check-in dibuka")
        return self


class EventOut(BaseModel):
    id: str
    id_pengajuan: str | None = None
    id_panitia: str
    nama_organisasi: str
    id_kategori: str
    kategori: str
    nama_event: str
    deskripsi: str
    tanggal_mulai: str
    tanggal_selesai: str
    lokasi_kampus: str
    gedung: str
    lantai: str
    nama_ruangan: str
    kuota: int
    terdaftar: int
    sisa_kuota: int
    status_pendaftaran: Literal["dibuka", "penuh", "selesai"]
    checkin_mulai: str
    checkin_selesai: str
    checkout_mulai: str
    checkout_selesai: str


class PengingatOut(BaseModel):
    id: str
    id_event: str
    waktu_ingat: str
    menit_sebelum: int
    terkirim: bool


class EventMyStatus(BaseModel):
    bookmarked: bool
    pengingat: PengingatOut | None = None
    pendaftaran_id: str | None = None


class PengingatIn(BaseModel):
    menit_sebelum: Literal[15, 60, 1440]


class BookmarkItem(BaseModel):
    id_event: str
    created_at: str
    event: EventOut
    pendaftaran_id: str | None = None
    pengingat_aktif: bool


class FlagOut(BaseModel):
    ok: bool
    pesan: str


class PengajuanOut(BaseModel):
    id: str
    id_panitia: str
    nama_organisasi: str
    kontak_panitia: str | None = None
    id_kategori: str
    kategori: str
    nama_event_diajukan: str
    deskripsi: str
    tanggal_mulai: str
    tanggal_selesai: str
    lokasi_kampus: str
    gedung: str
    lantai: str
    nama_ruangan: str
    kuota: int
    checkin_mulai: str
    checkin_selesai: str
    checkout_mulai: str
    checkout_selesai: str
    status: Literal["menunggu", "disetujui", "ditolak"]
    ditinjau: bool
    status_persetujuan: str | None = None
    status_penolakan: str | None = None
    alasan_penolakan: str | None = None
    id_event: str | None = None
    created_at: str


class TolakIn(BaseModel):
    alasan: str = Field(min_length=5, max_length=500)

    @field_validator("alasan")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 5:
            raise ValueError("Alasan penolakan wajib diisi (minimal 5 karakter)")
        return v


class EventQr(BaseModel):
    id_event: str
    nama_event: str
    checkin_kode: str
    checkout_kode: str
    checkin_payload: str
    checkout_payload: str
    checkin_mulai: str
    checkin_selesai: str
    checkout_mulai: str
    checkout_selesai: str
