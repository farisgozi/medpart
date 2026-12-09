"""Who the caller is and what they may do. Roles live in the app DB (users.role)."""

import os

from fastapi import Depends, HTTPException
from lib.db import DuplicateKeyError

from lib.db import db
from lib.util import iso_utc, new_id
from session_auth import require_user

ROLES = ["admin", "panitia", "mahasiswa"]
DEFAULT_ROLE = "mahasiswa"
RETIRED_ROLES: dict[str, str] = {}
RANK = {r: len(ROLES) - i for i, r in enumerate(ROLES)}

ENV = os.environ.get("MEDPART_ENV", "local")
IN_ENV = {"env": {"$in": [ENV, None]}}


def effective_role(role) -> str:
    role = RETIRED_ROLES.get(role, role)
    return role if role in ROLES else DEFAULT_ROLE


async def move_retired_roles() -> None:
    for old, new in RETIRED_ROLES.items():
        await db.users.update_many({"role": old}, {"$set": {"role": new}})


async def current_member(user: dict = Depends(require_user)) -> dict:
    uid = user["user_id"]
    member = await db.users.find_one({"user_id": uid}, {"_id": 0})
    if not member:
        raise HTTPException(status_code=401, detail="Akun tidak ditemukan")
    if member.get("env") != ENV:
        await db.users.update_one({"user_id": uid}, {"$set": {"env": ENV}})
    return {**member, "env": ENV, "role": effective_role(member.get("role"))}


def require_role(*roles: str):
    async def check(member: dict = Depends(current_member)) -> dict:
        if member["role"] not in roles:
            raise HTTPException(status_code=403, detail="Anda tidak memiliki akses untuk tindakan ini")
        return member

    return check


async def get_or_create_panitia(member: dict) -> dict:
    doc = await db.panitia.find_one({"user_id": member["user_id"]}, {"_id": 0})
    if doc:
        return doc
    doc = {
        "id": new_id(),
        "user_id": member["user_id"],
        "nama_organisasi": member.get("nama") or "Organisasi Mahasiswa",
        "kontak": member.get("email") or "-",
        "created_at": iso_utc(),
    }
    try:
        await db.panitia.insert_one(doc.copy())
    except DuplicateKeyError:
        doc = await db.panitia.find_one({"user_id": member["user_id"]}, {"_id": 0})
    return doc


async def require_organizer(member: dict = Depends(require_role("panitia", "admin"))) -> dict:
    if member["role"] == "admin":
        return {**member, "panitia": None, "event_scope": {}}
    panitia = await get_or_create_panitia(member)
    return {**member, "panitia": panitia, "event_scope": {"id_panitia": panitia["id"]}}


async def require_panitia_only(member: dict = Depends(require_role("panitia"))) -> dict:
    panitia = await get_or_create_panitia(member)
    return {**member, "panitia": panitia, "event_scope": {"id_panitia": panitia["id"]}}