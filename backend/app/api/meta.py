"""Slovníkové výčty – značky a kategorie (pro filtry v katalogu)."""
from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Kategorie, Parfem, Znacka
from ..schemas import Brand, Category

router = APIRouter(tags=["Katalog"])


@router.get("/brands", response_model=list[Brand])
def list_brands(db: Session = Depends(get_db)) -> list[Brand]:
    """Značky včetně počtu parfemů v katalogu (LEFT JOIN – značka bez parfemu zůstane)."""
    stmt = (
        select(
            Znacka.znacka_id,
            Znacka.nazev,
            Znacka.zeme_puvodu,
            Znacka.rok_zalozeni,
            Znacka.web,
            func.count(Parfem.parfem_id).label("pocet_parfmu"),
        )
        .outerjoin(Parfem, Znacka.znacka_id == Parfem.znacka_id)
        .group_by(
            Znacka.znacka_id,
            Znacka.nazev,
            Znacka.zeme_puvodu,
            Znacka.rok_zalozeni,
            Znacka.web,
        )
        .order_by(Znacka.nazev)
    )
    return [Brand.model_validate(dict(r._mapping)) for r in db.execute(stmt).all()]


@router.get("/categories", response_model=list[Category])
def list_categories(db: Session = Depends(get_db)) -> list[Category]:
    """Kategorie včetně počtu parfemů."""
    stmt = (
        select(
            Kategorie.kategorie_id,
            Kategorie.nazev,
            Kategorie.urceni,
            Kategorie.popis,
            Kategorie.aktivni,
            func.count(Parfem.parfem_id).label("pocet_parfmu"),
        )
        .outerjoin(Parfem, Kategorie.kategorie_id == Parfem.kategorie_id)
        .group_by(
            Kategorie.kategorie_id,
            Kategorie.nazev,
            Kategorie.urceni,
            Kategorie.popis,
            Kategorie.aktivni,
        )
        .order_by(Kategorie.nazev)
    )
    return [Category.model_validate(dict(r._mapping)) for r in db.execute(stmt).all()]
