"""Test-only helper for the Clerk development instance (never used by the app).

  python scripts/test_auth.py setup            # create/refresh the 3 test accounts + their roles in the app DB
  python scripts/test_auth.py token <role>     # print a 10-minute session JWT for curl (role: admin|panitia|mahasiswa)
  python scripts/test_auth.py ticket <role>    # print a one-time sign-in ticket for /sign-in?__clerk_ticket=<ticket>
"""

import asyncio
import json
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from dotenv import load_dotenv  # noqa: E402

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
from lib.db import db  # noqa: E402

SK = os.environ["CLERK_SECRET_KEY"]  # never print it
PASSWORD = os.environ["TEST_ACCOUNT_PASSWORD"]  # set in backend/.env; never commit it
ACCOUNTS = {
    "admin": {"email": "medpart.admin+clerk_test@example.com", "first": "Admin", "last": "Medpart", "nim": None},
    "panitia": {"email": "medpart.panitia+clerk_test@example.com", "first": "Rina", "last": "Kartika", "nim": "418250100777"},
    "mahasiswa": {"email": "medpart.mahasiswa+clerk_test@example.com", "first": "Nadia", "last": "Putri", "nim": "418250100123"},
}


def bapi(method: str, path: str, body: dict | None = None):
    req = urllib.request.Request("https://api.clerk.com/v1" + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": "Bearer " + SK, "Content-Type": "application/json",
                                          "User-Agent": "emergent-test"})
    return json.load(urllib.request.urlopen(req))


def clerk_user(role: str) -> dict:
    acc = ACCOUNTS[role]
    found = bapi("GET", "/users?" + urllib.parse.urlencode({"email_address": acc["email"]}))
    if found:
        return found[0]
    return bapi("POST", "/users", {"email_address": [acc["email"]], "password": PASSWORD, "skip_password_checks": True,
                                   "first_name": acc["first"], "last_name": acc["last"]})


async def setup() -> None:
    for role, acc in ACCOUNTS.items():
        u = clerk_user(role)
        await db.users.update_one({"user_id": u["id"]}, {"$set": {
            "role": role, "env": "preview", "email": acc["email"], "nama": f"{acc['first']} {acc['last']}",
            **({"nim": acc["nim"], "program_studi": "Teknik Informatika"} if acc["nim"] else {})},
            "$setOnInsert": {"created_at": "2026-12-01T00:00:00+00:00"}}, upsert=True)
        if role == "panitia":  # the test organizer manages the seeded BEM Universitas events
            await db.panitia.update_one({"id": "pan-bem"}, {"$set": {"user_id": u["id"]}})
        print(role, u["id"], acc["email"])


def token(role: str) -> str:
    u = clerk_user(role)
    session = bapi("POST", "/sessions", {"user_id": u["id"]})
    return bapi("POST", f"/sessions/{session['id']}/tokens", {"expires_in_seconds": 600})["jwt"]


def ticket(role: str) -> str:
    return bapi("POST", "/sign_in_tokens", {"user_id": clerk_user(role)["id"], "expires_in_seconds": 600})["token"]


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "setup"
    if cmd == "setup":
        asyncio.run(setup())
    elif cmd == "token":
        print(token(sys.argv[2]))
    elif cmd == "ticket":
        print(ticket(sys.argv[2]))
