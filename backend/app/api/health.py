"""Overeni bezhu – API + skutecny dotaz do MySQL (SELECT 1)."""
import logging
import time

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from ..db import get_db
from ..schemas import HealthResponse

logger = logging.getLogger("eshop.health")

router = APIRouter(tags=["Provoz"])


@router.get("/live")
def live() -> dict[str, str]:
    """Výpadek DB má vyřadit repliku z provozu bez restartu procesu."""
    return {"status": "ok"}


@router.get("/health", response_model=HealthResponse)
def health(db: Session = Depends(get_db)) -> HealthResponse:
    """Vrati 200 jen kdyz API *a* databaze odpovidaji; jinak 503."""
    try:
        start = time.perf_counter()
        db.execute(text("SELECT 1"))
        elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
    except SQLAlchemyError as exc:
        # Logujeme jen technickou chybu – bez citlivych detailu do odpovědi.
        logger.warning("Kontrola databáze selhala (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=503, detail="Databáze není dostupná – zkuste to později."
        ) from exc
    return HealthResponse(status="ok", db="ok", db_check_ms=elapsed_ms)
