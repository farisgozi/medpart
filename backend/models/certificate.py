"""DraftSertifikat + Sertifikat models (UC-10, UC-14) and the recap model (UC-16)."""

from typing import Literal

from pydantic import BaseModel, Field, field_validator


class DraftIn(BaseModel):
    judul_sertifikat: str = Field(min_length=3, max_length=60)
    isi_sertifikat: str = Field(min_length=5, max_length=200)
    tanda_tangan: str = Field(min_length=2, max_length=80)
    jabatan: str = Field(min_length=2, max_length=80)

    @field_validator("judul_sertifikat", "isi_sertifikat", "tanda_tangan", "jabatan")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Wajib diisi")
        return v


class DraftOut(BaseModel):
    id: str
    id_event: str
    judul_sertifikat: str
    isi_sertifikat: str
    tanda_tangan: str
    jabatan: str
    desain_template: str | None = None  # file id
    template_nama: str | None = None
    template_tipe: Literal["image", "pdf"] | None = None
    ttd_gambar: str | None = None  # file id
    updated_at: str


class SertifikatRingkas(BaseModel):
    id: str
    no_unik: str
    status_pengiriman: Literal["terkirim", "gagal"]
    email_terkirim: bool
    tanggal_terbit: str


class DistribusiRow(BaseModel):
    pendaftaran_id: str
    nama: str
    nim: str
    email: str | None = None
    status_hadir: str
    waktu_check_in: str | None = None
    waktu_check_out: str | None = None
    sertifikat: SertifikatRingkas | None = None


class DistribusiOut(BaseModel):
    id_event: str
    nama_event: str
    draft: DraftOut | None = None
    peserta: list[DistribusiRow]
    jumlah_hadir: int
    jumlah_terbit: int


class KirimOut(BaseModel):
    diterbitkan: int
    email_terkirim: int
    email_gagal: int
    pesan: str


class SertifikatOut(BaseModel):
    id: str
    id_event: str
    id_pendaftaran: str
    nama_event: str
    nama_organisasi: str
    nama_peserta: str
    no_unik: str
    qr_verifikasi: str
    tanggal_terbit: str
    status_pengiriman: Literal["terkirim", "gagal"]
    judul_sertifikat: str
    isi_sertifikat: str
    tanda_tangan: str
    jabatan: str
    tanggal_event: str
    waktu_check_in: str | None = None
    waktu_check_out: str | None = None


class VerifikasiOut(BaseModel):
    valid: bool
    nama_peserta: str | None = None
    nama_event: str | None = None
    nama_organisasi: str | None = None
    no_unik: str | None = None
    tanggal_terbit: str | None = None
    tanggal_event: str | None = None


class RekapRingkasan(BaseModel):
    jumlah_event: int
    total_kuota: int
    total_pendaftar: int
    total_check_in: int
    total_hadir: int
    tingkat_kehadiran: float  # % of registrants with status hadir
    keterisian_kuota: float   # % of quota filled


class RekapEvent(BaseModel):
    id: str
    nama_event: str
    kategori: str
    nama_organisasi: str
    tanggal_mulai: str
    kuota: int
    pendaftar: int
    check_in: int
    hadir: int
    tingkat_kehadiran: float


class RekapKategori(BaseModel):
    kategori: str
    jumlah_event: int
    pendaftar: int
    hadir: int


class RekapOut(BaseModel):
    dari: str | None = None
    sampai: str | None = None
    id_kategori: str | None = None
    ringkasan: RekapRingkasan
    per_event: list[RekapEvent]
    per_kategori: list[RekapKategori]
