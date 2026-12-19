"""
Hlavni FastAPI aplikace.

Start:  uvicorn app.main:app --reload
Swagger: po spusteni na http://localhost:8000/docs (vygenerovano automaticky).
"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from .api import health, meta, products
from .config import get_settings

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)-7s %(name)s | %(message)s",
)
logger = logging.getLogger("eshop")

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Pri startu jen oznámime nastartovani – DB overujeme az na /api/health."""
    logger.info("API nastartovalo (CORS povolené původy: %s)", settings.cors_list)
    yield
    logger.info("API ukoncuje se.")


app = FastAPI(
    title="E-shop s parfémy – API",
    version="0.1.0",
    description=(
        "Čtení katalogu nad MySQL schématem `eshop_parfemy` (školní projekt). "
        "Fáze 1: katalog parfemů, značky, kategorie, kontrola dostupnosti. "
        "Automatická dokumentace na adrese `/docs`."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_list,
    allow_credentials=False,
    allow_methods=["GET", "OPTIONS"],  # fáze 1 je jen čtení
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api")
app.include_router(products.router, prefix="/api")
app.include_router(meta.router, prefix="/api")


@app.exception_handler(SQLAlchemyError)
def sqlalchemy_error_handler(request: Request, exc: SQLAlchemyError) -> JSONResponse:
    """Jakákoli neocekávaná chyba od databaze → 503, ne traceback ven."""
    logger.error("Databázová chyba na %s: %s", request.url, exc)
    return JSONResponse(
        status_code=503,
        content={"detail": "Databáze není dostupná – zkuste to později."},
    )


@app.get("/", include_in_schema=False)
def root() -> dict:
    return {
        "app": "eshop-app API",
        "docs": "/docs",
        "health": "/api/health",
    }
