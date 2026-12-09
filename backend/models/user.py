"""User, profile, PanitiaEvent, role request (UC-15) and in-app notification models."""

from typing import Literal

from pydantic import BaseModel, Field


class PanitiaInfo(BaseModel):
    id: str
    nama_organisasi: str
    kontak: str


class RoleRequest(BaseModel):
    id: str
    user_id: str
    nama: str | None = None
    email: str | None = None
    nim: str | None = None
    requested_role: str
    nama_organisasi: str
    kontak: str
    alasan: str | None = None
    status: Literal["menunggu", "disetujui", "ditolak"]
    catatan_admin: str | None = None
    created_at: str
    reviewed_at: str | None = None


class Me(BaseModel):
    user_id: str
    email: str | None = None
    nama: str | None = None
    nim: str | None = None
    program_studi: str | None = None
    role: str
    profil_lengkap: bool
    panitia: PanitiaInfo | None = None
    role_request: RoleRequest | None = None


class ProfileUpdate(BaseModel):
    nama: str = Field(min_length=2, max_length=100)
    nim: str = Field(pattern=r"^\d{8,15}$")
    program_studi: str | None = Field(default=None, max_length=100)


class RoleRequestCreate(BaseModel):
    nama_organisasi: str = Field(min_length=3, max_length=100)
    kontak: str = Field(min_length=5, max_length=100)
    alasan: str | None = Field(default=None, max_length=500)


class RoleDecisionIn(BaseModel):
    catatan: str | None = Field(default=None, max_length=500)


class Notifikasi(BaseModel):
    id: str
    judul: str
    pesan: str
    link: str | None = None
    dibaca: bool
    created_at: str


class TodayOut(BaseModel):
    today: str
    now: str
    timezone: str


class UserRow(BaseModel):
    user_id: str
    email: str | None = None
    nama: str | None = None
    nim: str | None = None
    role: str
    created_at: str | None = None


class UsersPage(BaseModel):
    roles: list[str]
    users: list[UserRow]


class RoleIn(BaseModel):
    role: str


class RoleOut(BaseModel):
    user_id: str
    role: str
