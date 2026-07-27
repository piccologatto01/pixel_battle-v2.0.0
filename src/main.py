from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from src.api.routes.auth import router as auth_router
from src.api.routes.health import router as health_router
from src.api.routes.pixels import router as pixels_router
from src.core.config import get_settings
from src.db.postgres import engine
from src.db.redis import redis_client
from src.models.pixel import Base
from src.models.user import User  # noqa: F401 -- registers the table in metadata

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    await redis_client.aclose()
    await engine.dispose()


app = FastAPI(title=settings.app_name, lifespan=lifespan)
app.include_router(health_router)
app.include_router(auth_router)
app.include_router(pixels_router)

if STATIC_DIR.exists():
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
