"""
Hlavni FastAPI aplikace.

Start:  uvicorn app.main:app --reload
Swagger: po spusteni na http://localhost:8000/docs (vygenerovano automaticky).
"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from .api import (
    admin,
    admin_customers,
    admin_dashboard,
    admin_products,
    auth,
    cart,
    guest,
    health,
    meta,
    orders,
    passwords,
    products,
)
from .config import get_settings

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)-7s %(name)s | %(message)s",
)
logger = logging.getLogger("eshop")


class _BezDotazu(logging.Filter):
    """Hledaný e-mail či jméno nesmí do přístupového logu Uvicornu."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple) and len(record.args) == 5:
            host, method, path, version, status = record.args
            record.args = (host, method, str(path).partition("?")[0], version, status)
        return True


logging.getLogger("uvicorn.access").addFilter(_BezDotazu())

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Pri startu jen oznámime nastartovani – DB overujeme az na /api/health."""
    logger.info("API nastartovalo (CORS povolené původy: %s)", settings.cors_list)
    yield
    logger.info("API ukoncuje se.")


app = FastAPI(
    title="VELORA – API parfumerie",
    version="1.4.0",
    description=(
        "Katalog parfémů nad MySQL schématem `eshop_parfemy` (školní projekt). "
        "Fáze 1: katalog, značky, kategorie. "
        "Fáze 2: registrace a přihlášení zákazníků (Argon2id + JWT), trvalý "
        "košík v databázi, transakční vytváření objednávek se skladovými "
        "pohyby a historií stavů, administrátorský přehled. "
        "Nákup hosta, výdejní místa, správa hesla a volitelná simulace bez skutečných plateb. "
        "Automatická dokumentace na adrese `/docs`."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_list,
    allow_credentials=False,
    # JWT se posílá v hlavičce Authorization (ne cookie) → credentials vypnuty
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(guest.router, prefix="/api")
app.include_router(health.router, prefix="/api")
app.include_router(products.router, prefix="/api")
app.include_router(meta.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(passwords.router, prefix="/api")
app.include_router(cart.router, prefix="/api")
app.include_router(orders.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(admin_dashboard.router, prefix="/api")
app.include_router(admin_customers.router, prefix="/api")
app.include_router(admin_products.router, prefix="/api")


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    # Vstup, kontext i text validátoru mohou obsahovat osobní údaje či heslo.
    detail = []
    for e in exc.errors():
        loc = list(e["loc"][:2])
        if (tuple(loc) == ("body", "kontakt") and len(e["loc"]) > 2
                and e["loc"][2] in ("jmeno", "prijmeni", "telefon", "email")):
            loc.append(e["loc"][2])
        detail.append({"loc": loc, "type": e["type"], "msg": "Neplatná hodnota."})
    return JSONResponse(status_code=422, content={"detail": detail})


@app.exception_handler(SQLAlchemyError)
def sqlalchemy_error_handler(request: Request, exc: SQLAlchemyError) -> JSONResponse:
    """Jakákoli neocekávaná chyba od databaze → 503, ne traceback ven."""
    logger.error("Databázová chyba na %s: %s", request.url.path, type(exc).__name__)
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
