"""PendaftaranEvent + Kehadiran models (UC-03..06, UC-09)."""

from typing import Literal

from pydantic import BaseModel, Field, field_validator

from models.event import EventOut


class DaftarIn(BaseModel):
    nama: str = Field(min_length=2, max_length=100)
    nim: str = Field(pattern=r"^\d{8,15}$")
    program_studi: str = Field(min_length=2, max_length=100)
    no_hp: str = Field(pattern=r"^(\+62|62|0)8\d{7,12}$")

    @field_validator("nama", "program_studi")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Wajib diisi")
        return v


class Penanganan(BaseModel):
    waktu: str
    oleh: str
    tindakan: str
    catatan: str


class KehadiranOut(BaseModel):
    id: str
    waktu_check_in: str | None = None
    waktu_check_out: str | None = None
    status_hadir: Literal["belum", "check_in", "hadir"]
    penanganan: list[Penanganan] = []


class PendaftaranOut(BaseModel):
    id: str
    id_event: str
    id_mahasiswa: str
    nama: str
    nim: str
    email: str | None = None
    program_studi: str
    no_hp: str
    kode_tiket: str
    tanggal_daftar: str
    kehadiran: KehadiranOut
    event: EventOut | None = None
    sertifikat_id: str | None = None


class ScanIn(BaseModel):
    mode: Literal["checkin", "checkout"]
    qr: str = Field(min_length=1, max_length=300)


class ScanOut(BaseModel):
    pesan: str
    kehadiran: KehadiranOut
    nama_event: str


class PenangananIn(BaseModel):
    tindakan: Literal["check_in", "check_out", "catatan"]
    catatan: str = Field(min_length=3, max_length=500)
