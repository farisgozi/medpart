"""Sesi JWT sederhana — tanpa Clerk atau pihak ketiga lain."""

import os
from datetime import datetime, timedelta, timezone
from functools import lru_cache

import jwt
from fastapi import HTTPException, Request, Response
from passlib.context import CryptContext

COOKIE_NAME = "medpart_session"
ALGORITHM = "HS256"
TTL_DAYS = int(os.environ.get("SESSION_TTL_DAYS", "7"))

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def _cookie_secure() -> bool:
    if os.environ.get("COOKIE_SECURE", "").strip() in ("1", "true", "yes"):
        return True
    if os.environ.get("VERCEL_ENV") == "production":
        return True
    return False


def auth_secret() -> str:
    secret = (os.environ.get("AUTH_SECRET") or "").strip()
    if len(secret) < 16:
        raise HTTPException(503, "AUTH_SECRET belum dikonfigurasi (min. 16 karakter)")
    return secret


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    if not password_hash:
        return False
    return pwd_context.verify(password, password_hash)


def create_session_token(user_id: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=TTL_DAYS)).timestamp()),
    }
    return jwt.encode(payload, auth_secret(), algorithm=ALGORITHM)


def decode_session_token(token: str) -> dict:
    try:
        return jwt.decode(token, auth_secret(), algorithms=[ALGORITHM])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Sesi tidak valid atau kedaluwarsa")


def set_session_cookie(response: Response, token: str) -> None:
    kwargs: dict = {
        "key": COOKIE_NAME,
        "value": token,
        "httponly": True,
        "secure": _cookie_secure(),
        "samesite": "lax",
        "max_age": TTL_DAYS * 86400,
        "path": "/",
    }
    domain = (os.environ.get("COOKIE_DOMAIN") or "").strip()
    if domain:
        kwargs["domain"] = domain
    response.set_cookie(**kwargs)


def clear_session_cookie(response: Response) -> None:
    kwargs: dict = {"key": COOKIE_NAME, "path": "/", "secure": _cookie_secure(), "samesite": "lax"}
    domain = (os.environ.get("COOKIE_DOMAIN") or "").strip()
    if domain:
        kwargs["domain"] = domain
    response.delete_cookie(**kwargs)


def require_user(request: Request) -> dict:
    auth = request.headers.get("authorization", "")
    token = auth[7:] if auth.lower().startswith("bearer ") else request.cookies.get(COOKIE_NAME, "")
    if not token:
        raise HTTPException(status_code=401, detail="Belum masuk")
    claims = decode_session_token(token)
    uid = claims.get("sub")
    if not uid:
        raise HTTPException(status_code=401, detail="Token tidak valid")
    return {"user_id": uid, "claims": claims}