"""Who the caller is and what they may do. Roles live in the app DB (users.role), never in Clerk.

Model: RBAC + ownership.
- mahasiswa: calendar, bookmark, reminders, registration, attendance, own certificates, role request.
- panitia:   everything mahasiswa can + proposals and management of events owned by their PanitiaEvent profile.
- admin:     everything + proposal review, role requests, recap, users; may manage every event.
"""

import os

import requests
from fastapi import Depends, HTTPException
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from starlette.concurrency import run_in_threadpool

from clerk_auth import require_user
from lib.db import db
from lib.util import iso_utc, new_id

# The role list is code, so every publish ships it to Live. Highest first; keep `admin`.
ROLES = ["admin", "panitia", "mahasiswa"]
DEFAULT_ROLE = "mahasiswa"
RETIRED_ROLES: dict[str, str] = {}  # removed role -> role its people move to; keep entries
RANK = {r: len(ROLES) - i for i, r in enumerate(ROLES)}

# Which Clerk instance signed the person in: the first publish copies preview users into Live's database.
ENV = "live" if os.environ.get("CLERK_PUBLISHABLE_KEY", "").startswith("pk_live_") else "preview"
IN_ENV = {"env": {"$in": [ENV, None]}}


def effective_role(role) -> str:
    role = RETIRED_ROLES.get(role, role)
    return role if role in ROLES else DEFAULT_ROLE


async def move_retired_roles() -> None:  # Preview on restart, Live on the next publish
    for old, new in RETIRED_ROLES.items():
        await db.users.update_many({"role": old}, {"$set": {"role": new}})


def _clerk_user(user_id: str) -> dict:  # one Clerk lookup on first sign-in, never per request
    r = requests.get(f"https://api.clerk.com/v1/users/{user_id}", timeout=10,
                     headers={"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "emergent-app"})
    r.raise_for_status()
    return r.json()


def _is_admin_email(clerk_user: dict) -> bool:
    admins = {e.strip().lower() for e in os.environ.get("ADMIN_EMAIL", "").split(",") if e.strip()}
    return any(e["email_address"].lower() in admins and (e.get("verification") or {}).get("status") == "verified"
               for e in clerk_user.get("email_addresses", []))


def _primary_email(clerk_user: dict) -> str | None:
    pid = clerk_user.get("primary_email_address_id")
    emails = clerk_user.get("email_addresses", [])
    for e in emails:
        if e.get("id") == pid:
            return e["email_address"].lower()
    return emails[0]["email_address"].lower() if emails else None


async def current_member(user: dict = Depends(require_user)) -> dict:
    uid = user["user_id"]
    member = await db.users.find_one({"user_id": uid}, {"_id": 0})
    if member is None or not member.get("role"):  # first sign-in, or a user from before roles existed
        cu = await run_in_threadpool(_clerk_user, uid)
        role = "admin" if _is_admin_email(cu) else DEFAULT_ROLE
        nama = " ".join(p for p in [cu.get("first_name"), cu.get("last_name")] if p) or None
        await db.users.update_one({"user_id": uid, "role": {"$in": [None, ""]}}, {"$set": {"role": role}})
        try:
            member = await db.users.find_one_and_update(
                {"user_id": uid},
                {"$setOnInsert": {"user_id": uid, "role": role, "email": _primary_email(cu), "nama": nama,
                                  "program_studi": None, "created_at": iso_utc()}},
                upsert=True, projection={"_id": 0}, return_document=ReturnDocument.AFTER)
        except DuplicateKeyError:
            member = await db.users.find_one({"user_id": uid}, {"_id": 0})
    if member.get("env") != ENV:
        await db.users.update_one({"user_id": uid}, {"$set": {"env": ENV}})
    return {**member, "env": ENV, "role": effective_role(member["role"])}


def require_role(*roles: str):
    async def check(member: dict = Depends(current_member)) -> dict:
        if member["role"] not in roles:
            raise HTTPException(status_code=403, detail="Anda tidak memiliki akses untuk tindakan ini")
        return member
    return check


async def get_or_create_panitia(member: dict) -> dict:
    """The caller's PanitiaEvent profile (created lazily when an admin granted the role from the Users page)."""
    doc = await db.panitia.find_one({"user_id": member["user_id"]}, {"_id": 0})
    if doc:
        return doc
    doc = {"id": new_id(), "user_id": member["user_id"],
           "nama_organisasi": member.get("nama") or "Organisasi Mahasiswa",
           "kontak": member.get("email") or "-", "created_at": iso_utc()}
    try:
        await db.panitia.insert_one(doc.copy())
    except DuplicateKeyError:
        doc = await db.panitia.find_one({"user_id": member["user_id"]}, {"_id": 0})
    return doc


async def require_organizer(member: dict = Depends(require_role("panitia", "admin"))) -> dict:
    """Panitia (scoped to own events) or admin (all events). Adds `event_scope` for queries."""
    if member["role"] == "admin":
        return {**member, "panitia": None, "event_scope": {}}
    panitia = await get_or_create_panitia(member)
    return {**member, "panitia": panitia, "event_scope": {"id_panitia": panitia["id"]}}


async def require_panitia_only(member: dict = Depends(require_role("panitia"))) -> dict:
    panitia = await get_or_create_panitia(member)
    return {**member, "panitia": panitia, "event_scope": {"id_panitia": panitia["id"]}}
