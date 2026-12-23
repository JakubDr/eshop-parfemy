"""Počítadla v jedné sdílené DB. Volat před zápisy, pokus přežije chybu ověření."""
import hmac
from datetime import timedelta

from fastapi import HTTPException, Request
from sqlalchemy import select
from sqlalchemy.dialects.mysql import insert
from sqlalchemy.orm import Session

from .config import get_settings
from .models import LimitPozadavku
from .timeutil import utc_now_naive


def klient(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def povoleno(db: Session, akce: str, udaj: str, maximum: int) -> bool:
    klic = hmac.digest(get_settings().jwt_secret_key.encode(),
                       f"limit:{akce}:{udaj}".encode(), "sha256").hex()
    now = utc_now_naive()
    konec = now + timedelta(minutes=15)
    if db.get_bind().dialect.name == "mysql":
        # I první dva souběžné pokusy musí získat týž zámek.
        stmt = insert(LimitPozadavku).values(klic=klic, do=konec, pocet=0)
        db.execute(stmt.on_duplicate_key_update(klic=klic))
    radek = db.scalar(select(LimitPozadavku).where(LimitPozadavku.klic == klic)
                      .with_for_update().execution_options(populate_existing=True))
    if radek is None:
        radek = LimitPozadavku(klic=klic, do=konec, pocet=0)
        db.add(radek)
    if radek.do <= now:
        radek.do, radek.pocet = konec, 0
    if radek.pocet >= maximum:
        return False
    radek.pocet += 1
    return True


def omez(db: Session, akce: str, udaj: str, maximum: int):
    ok = povoleno(db, akce, udaj, maximum)
    db.commit()
    if not ok:
        raise HTTPException(429, "Příliš mnoho pokusů. Zkuste to za 15 minut.")
