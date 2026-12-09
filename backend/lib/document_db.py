"""Penyimpanan dokumen JSON di Vercel Postgres — API mirip koleksi Mongo (Motor)."""

from __future__ import annotations

import copy
import json
import logging
import os
import re
import uuid
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

from psycopg import AsyncConnection
from psycopg.errors import UniqueViolation
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

logger = logging.getLogger(__name__)

_pool: AsyncConnectionPool | None = None

# Primary key field per koleksi (sisanya pakai "id")
_PK: dict[str, str] = {"users": "user_id"}


class DuplicateKeyError(Exception):
    pass


class ReturnDocument:
    BEFORE = "before"
    AFTER = "after"


def _serverless() -> bool:
    return bool(os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV"))


def _clean_url(url: str) -> str:
    u = url.strip()
    u = u.replace("channel_binding=require&", "").replace("&channel_binding=require", "")
    u = u.replace("?channel_binding=require&", "?").replace("?channel_binding=require", "")
    if u.endswith("?"):
        u = u[:-1]
    return u


def _pg_url() -> str:
    order = (
        ("POSTGRES_URL_NON_POOLING", "DATABASE_URL_UNPOOLED", "POSTGRES_URL", "DATABASE_URL")
        if _serverless()
        else ("POSTGRES_URL", "DATABASE_URL", "POSTGRES_URL_NON_POOLING", "DATABASE_URL_UNPOOLED")
    )
    for key in order:
        v = (os.environ.get(key) or "").strip()
        if v:
            return _clean_url(v)
    raise RuntimeError("Set POSTGRES_URL (Vercel → Storage → Postgres)")


@asynccontextmanager
async def db_conn():
    """Pool di lokal; koneksi per-request di Vercel serverless."""
    if _serverless():
        conn = await AsyncConnection.connect(_pg_url(), row_factory=dict_row, autocommit=True)
        try:
            yield conn
        finally:
            await conn.close()
    else:
        async with db_conn() as conn:
            yield conn


async def get_pool() -> AsyncConnectionPool:
    global _pool
    if _pool is None:
        _pool = AsyncConnectionPool(
            conninfo=_pg_url(),
            min_size=0,
            max_size=5,
            kwargs={"row_factory": dict_row, "autocommit": True},
            open=False,
        )
        await _pool.open()
    return _pool


async def close_pool() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


def doc_pk(collection: str, doc: dict) -> str:
    field = _PK.get(collection, "id")
    val = doc.get(field)
    if val is None:
        raise ValueError(f"doc tanpa {field} untuk koleksi {collection}")
    return str(val)


def _json_path(field: str) -> str:
    return f"data->>'{field}'"


def _compile_value(field: str, val: Any, params: list) -> str:
    path = _json_path(field)
    if isinstance(val, dict):
        if "$in" in val:
            items = val["$in"]
            null_ok = any(x is None for x in items)
            literals = [x for x in items if x is not None]
            parts: list[str] = []
            if literals:
                params.append(literals)
                parts.append(f"{path} = ANY(%s::text[])")
            if null_ok:
                parts.append(f"({path} IS NULL)")
            return "(" + " OR ".join(parts) + ")" if parts else "TRUE"
        if "$ne" in val:
            v = val["$ne"]
            if v is True:
                return f"({path} IS NULL OR {path} NOT IN ('true','t','1'))"
            if v is False:
                return f"({path} IN ('true','t','1'))"
            params.append(str(v) if v is not None else None)
            return f"({path} IS DISTINCT FROM %s)"
        if "$lte" in val:
            params.append(str(val["$lte"]))
            return f"{path} <= %s"
        if "$lt" in val:
            params.append(str(val["$lt"]))
            return f"{path} < %s"
        if "$gte" in val:
            params.append(str(val["$gte"]))
            return f"{path} >= %s"
        if "$gt" in val:
            params.append(str(val["$gt"]))
            return f"{path} > %s"
    if isinstance(val, bool):
        params.append("true" if val else "false")
        return f"{path} = %s"
    if val is None:
        return f"({path} IS NULL)"
    params.append(str(val))
    return f"{path} = %s"


def compile_filter(filt: dict | None, params: list) -> str:
    if not filt:
        return "TRUE"
    parts: list[str] = []
    for key, val in filt.items():
        if key == "$or":
            branches = []
            for branch in val:
                branches.append("(" + compile_filter(branch, params) + ")")
            parts.append("(" + " OR ".join(branches) + ")")
        elif key == "$and":
            branches = ["(" + compile_filter(b, params) + ")" for b in val]
            parts.append("(" + " AND ".join(branches) + ")")
        else:
            parts.append(_compile_value(key, val, params))
    return " AND ".join(parts)


def _strip_projection(doc: dict, projection: dict | None) -> dict:
    if not projection:
        return doc
    if projection.get("_id") == 0:
        doc = {k: v for k, v in doc.items() if k != "_id"}
    include = [k for k, v in projection.items() if k != "_id" and v]
    if include:
        doc = {k: doc[k] for k in include if k in doc}
    return doc


def _apply_update(data: dict, update: dict) -> dict:
    out = copy.deepcopy(data)
    if "$set" in update:
        out.update(update["$set"])
    if "$inc" in update:
        for k, delta in update["$inc"].items():
            out[k] = int(out.get(k) or 0) + int(delta)
    return out


class AsyncCursor:
    def __init__(self, collection: str, filt: dict, projection: dict | None, sort_spec: list[tuple[str, int]] | None, limit: int | None):
        self.collection = collection
        self.filt = filt
        self.projection = projection
        self.sort_spec = sort_spec or []
        self.limit = limit

    async def to_list(self, length: int | None = None) -> list[dict]:
        lim = length if length is not None else self.limit
        params: list[Any] = [self.collection]
        where = compile_filter(self.filt, params)
        sql = f"SELECT data FROM documents WHERE collection = %s AND {where}"
        if self.sort_spec:
            orders = []
            for field, direction in self.sort_spec:
                orders.append(f"data->>'{field}' {'DESC' if direction < 0 else 'ASC'} NULLS LAST")
            sql += " ORDER BY " + ", ".join(orders)
        if lim is not None:
            sql += " LIMIT %s"
            params.append(int(lim))
        async with db_conn() as conn:
            rows = await (await conn.execute(sql, params)).fetchall()
        return [_strip_projection(dict(r["data"]), self.projection) for r in rows]

    def __aiter__(self) -> AsyncIterator[dict]:
        return self._iter()

    async def _iter(self) -> AsyncIterator[dict]:
        items = await self.to_list(None)
        for item in items:
            yield item


class Collection:
    def __init__(self, name: str):
        self.name = name

    def find(self, filt: dict | None = None, projection: dict | None = None) -> AsyncCursor:
        return AsyncCursor(self.name, filt or {}, projection, None, None)

    def sort(self, *args):  # noqa: D401 — chained on cursor
        raise TypeError("sort on find result: use AsyncCursor.sort")

    async def find_one(self, filt: dict | None = None, projection: dict | None = None, sort: list | None = None) -> dict | None:
        cursor = AsyncCursor(self.name, filt or {}, projection, sort, 1)
        rows = await cursor.to_list(1)
        return rows[0] if rows else None

    async def insert_one(self, doc: dict) -> None:
        pk = doc_pk(self.name, doc)
        payload = json.loads(json.dumps(doc, default=str))
        try:
            async with db_conn() as conn:
                await conn.execute(
                    "INSERT INTO documents (collection, doc_pk, data) VALUES (%s, %s, %s::jsonb)",
                    (self.name, pk, json.dumps(payload)),
                )
        except UniqueViolation as exc:
            raise DuplicateKeyError(str(exc)) from exc

    async def update_one(self, filt: dict, update: dict, upsert: bool = False) -> None:
        doc = await self.find_one(filt)
        if doc is None:
            if not upsert:
                return
            base = {}
            if "$setOnInsert" in update:
                base.update(update["$setOnInsert"])
            if "$set" in update:
                base.update(update["$set"])
            # isi filter ke dokumen baru
            for k, v in (filt or {}).items():
                if not k.startswith("$") and not isinstance(v, dict):
                    base[k] = v
            await self.insert_one(base)
            return
        merged = _apply_update(doc, update)
        if "$setOnInsert" in update:
            for k, v in update["$setOnInsert"].items():
                merged.setdefault(k, v)
        pk = doc_pk(self.name, merged)
        async with db_conn() as conn:
            await conn.execute(
                "UPDATE documents SET data = %s::jsonb, doc_pk = %s WHERE collection = %s AND doc_pk = %s",
                (json.dumps(merged, default=str), pk, self.name, doc_pk(self.name, doc)),
            )

    async def update_many(self, filt: dict, update: dict) -> None:
        params: list[Any] = [self.name]
        where = compile_filter(filt, params)
        async with db_conn() as conn:
            rows = await (await conn.execute(f"SELECT doc_pk, data FROM documents WHERE collection = %s AND {where}", params)).fetchall()
            for row in rows:
                data = dict(row["data"])
                merged = _apply_update(data, update)
                await conn.execute(
                    "UPDATE documents SET data = %s::jsonb WHERE collection = %s AND doc_pk = %s",
                    (json.dumps(merged, default=str), self.name, row["doc_pk"]),
                )

    async def delete_one(self, filt: dict) -> None:
        await self.delete_many(filt)

    async def claim_seat(self, event_id: str) -> dict | None:
        """Naikkan `terdaftar` satu jika masih di bawah `kuota` (atomik, khusus koleksi events)."""
        if self.name != "events":
            raise ValueError("claim_seat hanya untuk events")
        sql = """
            UPDATE documents
            SET data = jsonb_set(
                data, '{terdaftar}',
                to_jsonb(COALESCE((data->>'terdaftar')::int, 0) + 1),
                true
            )
            WHERE collection = 'events'
              AND doc_pk = %s
              AND COALESCE((data->>'terdaftar')::int, 0) < (data->>'kuota')::int
            RETURNING data
        """
        async with db_conn() as conn:
            row = await (await conn.execute(sql, (event_id,))).fetchone()
        return dict(row["data"]) if row else None

    async def delete_many(self, filt: dict) -> None:
        params: list[Any] = [self.name]
        where = compile_filter(filt, params)
        async with db_conn() as conn:
            await conn.execute(f"DELETE FROM documents WHERE collection = %s AND {where}", params)

    async def count_documents(self, filt: dict) -> int:
        params: list[Any] = [self.name]
        where = compile_filter(filt, params)
        async with db_conn() as conn:
            row = await (await conn.execute(f"SELECT COUNT(*)::int AS n FROM documents WHERE collection = %s AND {where}", params)).fetchone()
        return int(row["n"])

    async def find_one_and_update(
        self,
        filt: dict,
        update: dict,
        upsert: bool = False,
        projection: dict | None = None,
        return_document: str | None = None,
    ) -> dict | None:
        doc = await self.find_one(filt)
        if doc is None:
            if not upsert:
                return None
            base: dict = {}
            for k, v in filt.items():
                if not k.startswith("$") and not isinstance(v, dict):
                    base[k] = v
            base.update(update.get("$setOnInsert", {}))
            base.update(update.get("$set", {}))
            if self.name not in _PK and "id" not in base:
                base.setdefault("id", str(uuid.uuid4()))
            try:
                await self.insert_one(base)
            except DuplicateKeyError:
                doc = await self.find_one(filt)
                if not doc:
                    return None
            else:
                out = base
                return _strip_projection(out, projection)
        before = copy.deepcopy(doc)
        merged = _apply_update(doc, update)
        wparams: list[Any] = [self.name]
        where = compile_filter(filt, wparams)
        sql = f"UPDATE documents SET data = %s::jsonb WHERE collection = %s AND {where} RETURNING data"
        exec_params = [json.dumps(merged, default=str), self.name, *wparams[1:]]
        async with db_conn() as conn:
            row = await (await conn.execute(sql, exec_params)).fetchone()
        if not row:
            return None
        after = dict(row["data"])
        pick = after if return_document == ReturnDocument.AFTER else before
        return _strip_projection(pick, projection)

    async def aggregate(self, pipeline: list[dict]) -> AsyncIterator[dict]:
        """Hanya pipeline $match + $group yang dipakai admin rekap."""
        match = pipeline[0].get("$match", {}) if pipeline else {}
        group = pipeline[1].get("$group", {}) if len(pipeline) > 1 else {}
        params: list[Any] = [self.name]
        where = compile_filter(match, params)
        async with db_conn() as conn:
            rows = await (await conn.execute(f"SELECT data FROM documents WHERE collection = %s AND {where}", params)).fetchall()
        buckets: dict[Any, int] = {}
        for row in rows:
            d = dict(row["data"])
            if "_id" in group and "$sum" in group:
                gid_spec = group["_id"]
                if isinstance(gid_spec, str) and gid_spec.startswith("$"):
                    field = gid_spec[1:]
                    key = d.get(field)
                elif isinstance(gid_spec, dict):
                    key = tuple(d.get(k[1:] if k.startswith("$") else k) for k in gid_spec.values())
                else:
                    key = gid_spec
                buckets[key] = buckets.get(key, 0) + 1
        for key, n in buckets.items():
            if isinstance(key, tuple):
                yield {"_id": dict(zip(["e", "s"], key)), "n": n}
            else:
                yield {"_id": key, "n": n}


# Method chaining: cursor.sort()
def _cursor_sort(self: AsyncCursor, key, direction=-1):
    self.sort_spec = [(key, direction)] if isinstance(key, str) else list(key)
    return self


AsyncCursor.sort = _cursor_sort  # type: ignore[method-assign]


class Database:
    def __getitem__(self, name: str) -> Collection:
        return Collection(name)

    def __getattr__(self, name: str) -> Collection:
        if name.startswith("_"):
            raise AttributeError(name)
        return Collection(name)


db = Database()


class _Client:
    async def close(self):
        await close_pool()


client = _Client()

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS documents (
  collection TEXT NOT NULL,
  doc_pk TEXT NOT NULL,
  data JSONB NOT NULL,
  PRIMARY KEY (collection, doc_pk)
);
CREATE INDEX IF NOT EXISTS documents_collection ON documents (collection);
CREATE INDEX IF NOT EXISTS documents_data_gin ON documents USING gin (data jsonb_path_ops);

CREATE TABLE IF NOT EXISTS file_blobs (
  path TEXT PRIMARY KEY,
  data BYTEA NOT NULL,
  content_type TEXT NOT NULL,
  size INT NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email ON documents ((data->>'email'))
  WHERE collection = 'users' AND (data->>'email') IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_nim ON documents ((data->>'nim'))
  WHERE collection = 'users' AND (data->>'nim') IS NOT NULL AND (data->>'nim') <> '';
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_user_id ON documents (doc_pk)
  WHERE collection = 'users';
"""


async def ensure_indexes() -> None:
    async with db_conn() as conn:
        for stmt in filter(None, re.split(r";\s*\n", SCHEMA_SQL.strip())):
            s = stmt.strip()
            if s:
                try:
                    await conn.execute(s)
                except Exception as exc:
                    logger.error("ensure_indexes SQL: %s — %s", s[:80], exc)