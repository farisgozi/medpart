"""Vercel Postgres — impor `db` / `client` / `ensure_indexes` dari sini."""

from lib.document_db import (  # noqa: F401
    DuplicateKeyError,
    ReturnDocument,
    client,
    close_pool,
    db,
    ensure_indexes,
)