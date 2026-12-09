"""Entrypoint serverless Vercel — semua route /api/*."""

import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

from server import app  # noqa: E402  FastAPI instance