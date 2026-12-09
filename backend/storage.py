"""Berkas: Postgres BYTEA (Vercel) — tanpa disk lokal atau Emergent."""

import hashlib
import os
from pathlib import Path

import requests
from psycopg import Connection

from lib.document_db import _pg_url

STORAGE_URL_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_URL_BASE.rstrip("/") + "/objstore/api/v1/storage"
APP_NAME = "medpart"

_BACKEND_DIR = Path(__file__).resolve().parent
_DEFAULT_LOCAL = _BACKEND_DIR / "data" / "objects"


def storage_mode() -> str:
    explicit = (os.environ.get("STORAGE_MODE") or "").strip().lower()
    if explicit in ("postgres", "local", "emergent"):
        return explicit
    if (os.environ.get("EMERGENT_STORAGE_KEY") or "").strip():
        return "emergent"
    if os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV") or os.environ.get("POSTGRES_URL"):
        return "postgres"
    return "local"


def storage_key() -> str:
    key = os.environ.get("EMERGENT_STORAGE_KEY")
    if not key:
        raise RuntimeError("EMERGENT_STORAGE_KEY is not set")
    return key


def _put_postgres(path: str, data: bytes, content_type: str) -> dict:
    safe = path.replace("\\", "/").lstrip("/")
    if ".." in safe.split("/"):
        raise ValueError("invalid storage path")
    with Connection.connect(_pg_url()) as conn:
        conn.execute(
            """
            INSERT INTO file_blobs (path, data, content_type, size)
            VALUES (%s, %s, %s, %s)
            ON CONFLICT (path) DO UPDATE SET data = EXCLUDED.data, content_type = EXCLUDED.content_type, size = EXCLUDED.size
            """,
            (safe, data, content_type, len(data)),
        )
        conn.commit()
    return {"path": safe, "size": len(data), "etag": hashlib.md5(data).hexdigest()}


def _get_postgres(path: str) -> tuple[bytes, str]:
    safe = path.replace("\\", "/").lstrip("/")
    with Connection.connect(_pg_url()) as conn:
        row = conn.execute("SELECT data, content_type FROM file_blobs WHERE path = %s", (safe,)).fetchone()
    if not row:
        raise FileNotFoundError(path)
    return bytes(row[0]), row[1] or "application/octet-stream"


def _local_path(path: str) -> Path:
    safe = path.replace("\\", "/").lstrip("/")
    if ".." in safe.split("/"):
        raise ValueError("invalid storage path")
    return _DEFAULT_LOCAL / safe


def _put_local(path: str, data: bytes, content_type: str) -> dict:
    dest = _local_path(path)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return {"path": path, "size": len(data), "etag": hashlib.md5(data).hexdigest()}


def _get_local(path: str) -> tuple[bytes, str]:
    dest = _local_path(path)
    if not dest.is_file():
        raise FileNotFoundError(path)
    return dest.read_bytes(), "application/octet-stream"


def put_object(path: str, data: bytes, content_type: str) -> dict:
    mode = storage_mode()
    if mode == "emergent":
        resp = requests.put(
            f"{STORAGE_URL}/objects/{path}",
            headers={"X-Storage-Key": storage_key(), "Content-Type": content_type},
            data=data,
            timeout=120,
        )
        resp.raise_for_status()
        return resp.json()
    if mode == "postgres":
        return _put_postgres(path, data, content_type)
    return _put_local(path, data, content_type)


def get_object(path: str) -> tuple[bytes, str]:
    mode = storage_mode()
    if mode == "emergent":
        resp = requests.get(
            f"{STORAGE_URL}/objects/{path}",
            headers={"X-Storage-Key": storage_key()},
            timeout=60,
        )
        resp.raise_for_status()
        return resp.content, resp.headers.get("Content-Type", "application/octet-stream")
    if mode == "postgres":
        return _get_postgres(path)
    return _get_local(path)