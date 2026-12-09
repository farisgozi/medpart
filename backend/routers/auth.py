"""Login, daftar mahasiswa, dan logout — auth mandiri."""

import re

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, field_validator

from lib.authz import ENV, current_member, effective_role
from lib.db import db
from lib.util import iso_utc, new_id
from routers.me import build_me
from session_auth import (
    clear_session_cookie,
    create_session_token,
    hash_password,
    set_session_cookie,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])


class LoginIn(BaseModel):
    login: str = Field(..., min_length=3, description="Email atau NIM")
    password: str = Field(..., min_length=6)


class RegisterIn(BaseModel):
    email: str
    password: str = Field(..., min_length=6)
    nama: str = Field(..., min_length=2)
    nim: str = Field(..., min_length=5)

    @field_validator("email")
    @classmethod
    def norm_email(cls, v: str) -> str:
        e = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", e):
            raise ValueError("Format email tidak valid")
        return e


def _session_response(member: dict, response: Response):
    token = create_session_token(member["user_id"])
    set_session_cookie(response, token)
    return {"ok": True, "token": token, "user_id": member["user_id"], "role": member["role"]}


async def _find_by_login(login: str) -> dict | None:
    raw = login.strip()
    if "@" in raw:
        return await db.users.find_one({"email": raw.lower()}, {"_id": 0})
    return await db.users.find_one({"nim": raw}, {"_id": 0})


@router.post("/login")
async def login(body: LoginIn, response: Response):
    doc = await _find_by_login(body.login)
    if not doc or not verify_password(body.password, doc.get("password_hash") or ""):
        raise HTTPException(401, "Email/NIM atau kata sandi salah")
    member = {**doc, "role": effective_role(doc.get("role")), "env": ENV}
    out = await build_me(member)
    base = _session_response(member, response)
    return {**base, "me": out}


@router.post("/register", status_code=201)
async def register(body: RegisterIn, response: Response):
    if await db.users.find_one({"email": body.email}):
        raise HTTPException(409, "Email sudah terdaftar")
    if await db.users.find_one({"nim": body.nim.strip()}):
        raise HTTPException(409, "NIM sudah digunakan")
    user_id = new_id()
    doc = {
        "user_id": user_id,
        "email": body.email,
        "password_hash": hash_password(body.password),
        "nama": body.nama.strip(),
        "nim": body.nim.strip(),
        "program_studi": None,
        "role": "mahasiswa",
        "env": ENV,
        "created_at": iso_utc(),
    }
    await db.users.insert_one(doc)
    member = {**doc, "role": "mahasiswa"}
    out = await build_me(member)
    base = _session_response(member, response)
    return {**base, "me": out}


@router.post("/logout")
async def logout(response: Response):
    clear_session_cookie(response)
    return {"ok": True}


@router.get("/session")
async def session_check(member: dict = Depends(current_member)):
    return await build_me(member)