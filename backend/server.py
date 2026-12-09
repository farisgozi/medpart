import asyncio
from contextlib import asynccontextmanager, suppress
from fastapi import FastAPI, APIRouter
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os
import logging
from pathlib import Path


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
from lib.db import close_pool, db, ensure_indexes  # noqa: E402,F401

from lib.authz import move_retired_roles  # noqa: E402
from routers import admin, attendance, auth, certificates, cron, events, me, panitia, setup  # noqa: E402


# Startup runs before the yield, shutdown after it. Add your own setup/teardown here.
def _on_vercel() -> bool:
    return bool(os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    if _on_vercel():
        try:
            await ensure_indexes()
            await move_retired_roles()
        except Exception as exc:
            logger.warning("Database belum terhubung (pasang Neon/Postgres di Vercel): %s", exc)
        yield
        return
    app.state.index_task = asyncio.create_task(ensure_indexes())
    await move_retired_roles()
    yield
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    await close_pool()


# Create the main app without a prefix
app = FastAPI(lifespan=lifespan, title="Medpart API")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


@api_router.get("/")
async def root():
    return {"message": "Medpart API"}


for module in (auth, setup, me, events, attendance, panitia, certificates, admin, cron):
    api_router.include_router(module.router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Include the routers in the main app (must stay last)
app.include_router(api_router)
