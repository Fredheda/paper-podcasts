"""FastAPI application entrypoint."""

import logging

from fastapi import FastAPI

from .rate_limit import rate_limit
from .routes.chat import router as chat_router
from .routes.health import router as health_router
from .routes.jobs import router as jobs_router
from .routes.library import router as library_router
from .state import lifespan

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)


def create_app() -> FastAPI:
    app = FastAPI(title="Paper Podcasts API", version="0.1.0", lifespan=lifespan)
    app.middleware("http")(rate_limit)
    app.include_router(health_router)
    app.include_router(jobs_router)
    app.include_router(library_router)
    app.include_router(chat_router)
    return app


# Uvicorn target: `backend.app.main:app`
app = create_app()
