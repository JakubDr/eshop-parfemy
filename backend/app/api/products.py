"""
Katalog parfemu – hledani, filtry, radeni, stránkovani.

Vsechny filtry jdou do SQL pomoci SQLAlchemy (parametrizovane dotazy -> zadne
SQL injectiony). Pozor na to, ze `q` muze obsahovat speciálni znaky LIKE
(`%`, `_`) – proto je escapovane pomoci `_like_pattern`.
"""
from __future__ import annotations

import math
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Kategorie, Koncentrace, Parfem, Urceni, Znacka
from ..schemas import Page, ProductBrief, ProductDetail

router = APIRouter(tags=["Katalog"])

SortOption = Literal[
    "cena_asc", "cena_desc", "hodnoceni_asc", "hodnoceni_desc", "nazev_asc"
]

# Radeni ma vzdy pojistku podle parfem_id, aby stránkovani bylo stabilni
# (bez ni by MySQL mohl pri shodnych cenach radit radek jinak pri kazdem dotazu).
_SORTS: dict[str, tuple] = {
    "cena_asc": (Parfem.cena.asc(), Parfem.parfem_id.asc()),
    "cena_desc": (Parfem.cena.desc(), Parfem.parfem_id.asc()),
    "hodnoceni_asc": (Parfem.hodnoceni.asc(), Parfem.parfem_id.asc()),
    "hodnoceni_desc": (Parfem.hodnoceni.desc(), Parfem.parfem_id.asc()),
    "nazev_asc": (Parfem.nazev.asc(), Parfem.parfem_id.asc()),
}


def _like_pattern(raw: str) -> str:
    """Escapuje `%` a `_` ve vstupu uzivatele, aby hledani platilo doslovně."""
    escaped = raw.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def _base_select():
    """Spolecny zaklad pro katalog i detail – JOIN na znacku i kategorii."""
    return (
        select(
            Parfem.parfem_id,
            Parfem.nazev,
            Parfem.koncentrace,
            Parfem.objem_ml,
            Parfem.cena,
            Parfem.skladem,
            Parfem.hodnoceni,
            Parfem.znacka_id,
            Parfem.kategorie_id,
            Znacka.nazev.label("znacka_nazev"),
            Kategorie.nazev.label("kategorie_nazev"),
            Kategorie.urceni,
        )
        .join(Znacka, Parfem.znacka_id == Znacka.znacka_id)
        .join(Kategorie, Parfem.kategorie_id == Kategorie.kategorie_id)
    )


@router.get("/products", response_model=Page[ProductBrief])
def list_products(
    db: Session = Depends(get_db),
    q: Optional[str] = Query(
        None,
        min_length=1,
        max_length=120,
        description="vyhledavani v nazvu parfemu (pri collation _ai_ci nehledí na diakritiku)",
    ),
    znacka_id: Optional[int] = Query(None, ge=1, description="filtr podle znacky"),
    kategorie_id: Optional[int] = Query(None, ge=1, description="filtr podle kategorie"),
    koncentrace: Optional[Koncentrace] = Query(None, description="EDC/EDT/EDP/Parfum/Extrait"),
    urceni: Optional[Urceni] = Query(None, description="určeni kategorie (damska/panska/...)"),
    cena_min: Optional[float] = Query(None, ge=0, description="cena od (Kč)"),
    cena_max: Optional[float] = Query(None, ge=0, description="cena do (Kč)"),
    sort: SortOption = Query("cena_asc", description="zpusob radeni"),
    page: int = Query(1, ge=1, description="strana od 1"),
    page_size: int = Query(12, ge=1, le=100, description="velikost strany"),
) -> Page[ProductBrief]:
    """Vypis parfemu s filtry, řazením a stránkováním (JOIN na znacku/kategorii)."""
    stmt = _base_select()

    if q:
        stmt = stmt.where(Parfem.nazev.like(_like_pattern(q), escape="\\"))
    if znacka_id:
        stmt = stmt.where(Parfem.znacka_id == znacka_id)
    if kategorie_id:
        stmt = stmt.where(Parfem.kategorie_id == kategorie_id)
    if koncentrace:
        stmt = stmt.where(Parfem.koncentrace == koncentrace)
    if urceni:
        stmt = stmt.where(Kategorie.urceni == urceni)
    if cena_min is not None:
        stmt = stmt.where(Parfem.cena >= cena_min)
    if cena_max is not None:
        stmt = stmt.where(Parfem.cena <= cena_max)

    # Celkovy pocet – bez ORDER BY (zbytecne) a bez LIMITu (nas obalka to potrebuje).
    total = (
        db.execute(
            select(func.count()).select_from(stmt.order_by(None).subquery())
        ).scalar()
        or 0
    )
    pages = max(1, math.ceil(total / page_size))

    stmt = stmt.order_by(*_SORTS[sort]).offset((page - 1) * page_size).limit(page_size)
    rows = db.execute(stmt).all()
    items = [ProductBrief.model_validate(dict(r._mapping)) for r in rows]

    return Page(items=items, total=total, page=page, page_size=page_size, pages=pages)


@router.get("/products/{parfem_id}", response_model=ProductDetail)
def get_product(
    parfem_id: int = Path(ge=1, description="ID parfému"),
    db: Session = Depends(get_db),
) -> ProductDetail:
    """Detail parfemu vcetne plnych udaju o znacke a kategorii."""
    # Zde zamernej volime `select(Parfem, ...)` – potrebujeme i celou ORM
    # entitu, abychom pres vztahy dostali plne udaje o znacce a kategorii.
    stmt = (
        select(
            Parfem,
            Znacka.nazev.label("znacka_nazev"),
            Kategorie.nazev.label("kategorie_nazev"),
            Kategorie.urceni,
        )
        .join(Znacka, Parfem.znacka_id == Znacka.znacka_id)
        .join(Kategorie, Parfem.kategorie_id == Kategorie.kategorie_id)
        .where(Parfem.parfem_id == parfem_id)
    )
    row = db.execute(stmt).first()
    if row is None:
        raise HTTPException(status_code=404, detail=f"Produkt s číslem {parfem_id} jsme v katalogu nenašli.")

    parfem_obj = row[0]  # celá ORM entita – ze ní vezmeme základní sloupce i vztahy
    data = {
        "parfem_id": parfem_obj.parfem_id,
        "nazev": parfem_obj.nazev,
        "koncentrace": parfem_obj.koncentrace,
        "objem_ml": parfem_obj.objem_ml,
        "cena": parfem_obj.cena,
        "skladem": parfem_obj.skladem,
        "hodnoceni": parfem_obj.hodnoceni,
        "znacka_id": parfem_obj.znacka_id,
        "kategorie_id": parfem_obj.kategorie_id,
        "znacka_nazev": row._mapping["znacka_nazev"],
        "kategorie_nazev": row._mapping["kategorie_nazev"],
        "urceni": row._mapping["urceni"],
        "popis": parfem_obj.popis,
        "znacka": parfem_obj.znacka,
        "kategorie": parfem_obj.kategorie,
    }
    return ProductDetail.model_validate(data)
