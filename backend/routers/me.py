"""Profile, role request (UC-15 requester side), notifications and server 'today'."""

from fastapi import APIRouter, Depends, HTTPException
from pymongo.errors import DuplicateKeyError

from lib.authz import current_member
from lib.dates import today_iso
from lib.db import db
from lib.util import TZ, iso_utc, new_id
from models.user import (Me, Notifikasi, PanitiaInfo, ProfileUpdate, RoleRequest, RoleRequestCreate,
                         TodayOut)

router = APIRouter()


async def build_me(member: dict) -> Me:
    panitia = await db.panitia.find_one({"user_id": member["user_id"]}, {"_id": 0})
    req = await db.role_requests.find_one({"user_id": member["user_id"]}, {"_id": 0}, sort=[("created_at", -1)])
    return Me(
        user_id=member["user_id"], email=member.get("email"), nama=member.get("nama"), nim=member.get("nim"),
        program_studi=member.get("program_studi"), role=member["role"],
        profil_lengkap=bool(member.get("nama") and member.get("nim")),
        panitia=PanitiaInfo(**panitia) if panitia and member["role"] in ("panitia", "admin") else None,
        role_request=RoleRequest(**req) if req else None,
    )


@router.get("/meta/today", response_model=TodayOut)
async def meta_today():
    return TodayOut(today=today_iso(str(TZ)), now=iso_utc(), timezone=str(TZ))


@router.get("/me", response_model=Me)
async def get_me(member: dict = Depends(current_member)):
    return await build_me(member)


@router.put("/me/profil", response_model=Me)
async def update_profile(body: ProfileUpdate, member: dict = Depends(current_member)):
    try:
        await db.users.update_one({"user_id": member["user_id"]},
                                  {"$set": {"nama": body.nama.strip(), "nim": body.nim,
                                            "program_studi": (body.program_studi or "").strip() or None}})
    except DuplicateKeyError:
        raise HTTPException(409, "NIM sudah digunakan oleh akun lain")
    fresh = await db.users.find_one({"user_id": member["user_id"]}, {"_id": 0})
    return await build_me({**fresh, "role": member["role"]})


@router.post("/me/role-request", response_model=RoleRequest, status_code=201)
async def create_role_request(body: RoleRequestCreate, member: dict = Depends(current_member)):
    if member["role"] != "mahasiswa":
        raise HTTPException(409, "Akun Anda sudah memiliki role panitia atau admin")
    if not member.get("nama"):
        raise HTTPException(409, "Lengkapi profil (nama dan NIM) sebelum mengajukan role")
    if await db.role_requests.find_one({"user_id": member["user_id"], "status": "menunggu"}):
        raise HTTPException(409, "Masih ada permintaan role yang menunggu persetujuan")
    doc = {"id": new_id(), "user_id": member["user_id"], "nama": member.get("nama"), "email": member.get("email"),
           "nim": member.get("nim"), "requested_role": "panitia", "nama_organisasi": body.nama_organisasi.strip(),
           "kontak": body.kontak.strip(), "alasan": (body.alasan or "").strip() or None, "status": "menunggu",
           "catatan_admin": None, "created_at": iso_utc(), "reviewed_at": None}
    await db.role_requests.insert_one(doc.copy())
    return RoleRequest(**doc)


@router.get("/notifikasi", response_model=list[Notifikasi])
async def list_notifikasi(member: dict = Depends(current_member)):
    docs = await db.notifikasi.find({"user_id": member["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)
    return [Notifikasi(**d) for d in docs]


@router.post("/notifikasi/baca", response_model=list[Notifikasi])
async def read_notifikasi(member: dict = Depends(current_member)):
    await db.notifikasi.update_many({"user_id": member["user_id"], "dibaca": False}, {"$set": {"dibaca": True}})
    docs = await db.notifikasi.find({"user_id": member["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)
    return [Notifikasi(**d) for d in docs]
