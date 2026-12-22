"""
Administrace katalogu a skladu (fáze 7).

Pravidla hlídaná na backendu:
- každá routa vyžaduje `get_current_admin`,
- ruční skladová změna SMÍ jít jen přes ledger `skladovy_pohyb` – jamais
  přepisujeme `parfem.skladem` bez záznamu o pohybu (byl by konec historii),
- důvod ruční změny je povinný, záporná zásoba je zakázaná,
- změna aktuální ceny produktu nikdy neovlivní staré objednávky – ty mají
  vlastní zmrazenou `cena_za_kus` v `polozka_objednavky`,
- transakce s řádkovým zámkem (`FOR UPDATE`) proti souběhu nákup vs. korekce.
"""
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import (
    Kategorie,
    Parfem,
    SkladovyPohyb,
    TypPohybu,
    Uzivatel,
    Znacka,
)
from ..schemas import (
    NIZKA_ZASOBA,
    AdminPohybOut,
    AdminProductCreateRequest,
    AdminProductDetail,
    AdminProductOut,
    AdminProductPatchRequest,
    AdminStockAdjustRequest,
    Brand,
    Category,
    Page,
)
from ..security import get_current_admin
from ._search import like_pattern

router = APIRouter(prefix="/admin", tags=["Administrace – produkty a sklad"])

SortOption = Literal[
    "id_desc", "id_asc", "cena_asc", "cena_desc", "sklad_asc", "sklad_desc", "nazev_asc"
]
StavZasoby = Literal["skladem", "nizka", "vyprodane"]


def _pohyb_out(
    pohyb_id: int,
    parfem_id: int,
    parfem_nazev: str,
    znacka_nazev: str,
    objednavka_id: int | None,
    typ: str,
    zmena: int,
    stav_po: int,
    uzivatel_id: int | None,
    uzivatel_email: str | None,
    poznamka: str | None,
    cas: datetime,
) -> AdminPohybOut:
    return AdminPohybOut(
        pohyb_id=pohyb_id,
        parfem_id=parfem_id,
        parfem_nazev=parfem_nazev,
        znacka_nazev=znacka_nazev,
        objednavka_id=objednavka_id,
        typ=typ,  # type: ignore[arg-type]
        zmena=zmena,
        stav_po=stav_po,
        uzivatel_id=uzivatel_id,
        uzivatel_email=uzivatel_email,
        poznamka=poznamka,
        cas=cas.isoformat(),
    )


def _pohyby_select():
    """Pohyb + název zboží + e-mail osoby, která pohyb causeda (kdo to způsobil)."""
    return (
        select(
            SkladovyPohyb.pohyb_id,
            SkladovyPohyb.parfem_id,
            Parfem.nazev.label("parfem_nazev"),
            Znacka.nazev.label("znacka_nazev"),
            SkladovyPohyb.objednavka_id,
            SkladovyPohyb.typ,
            SkladovyPohyb.zmena,
            SkladovyPohyb.stav_po,
            SkladovyPohyb.uzivatel_id,
            Uzivatel.email.label("uzivatel_email"),
            SkladovyPohyb.poznamka,
            SkladovyPohyb.vytvoreno,
        )
        .join(Parfem, SkladovyPohyb.parfem_id == Parfem.parfem_id)
        .join(Znacka, Parfem.znacka_id == Znacka.znacka_id)
        .outerjoin(Uzivatel, SkladovyPohyb.uzivatel_id == Uzivatel.uzivatel_id)
    )


def _detail(db: Session, parfem_id: int) -> AdminProductDetail:
    """Kompletní spravovatelský detail produktu + posledních 10 pohybů."""
    r = db.execute(
        select(
            Parfem,
            Znacka.nazev.label("znacka_nazev"),
            Kategorie.nazev.label("kategorie_nazev"),
            Kategorie.urceni,
        )
        .join(Znacka, Parfem.znacka_id == Znacka.znacka_id)
        .join(Kategorie, Parfem.kategorie_id == Kategorie.kategorie_id)
        .where(Parfem.parfem_id == parfem_id)
    ).first()
    if r is None:
        raise HTTPException(status_code=404, detail="Produkt nebyl nalezen.")
    parfem = r[0]

    radky = db.execute(
        _pohyby_select()
        .where(SkladovyPohyb.parfem_id == parfem_id)
        .order_by(SkladovyPohyb.pohyb_id.desc())
        .limit(10)
    ).all()
    posledni = [_pohyb_out(*row._mapping.values()) for row in radky]

    return AdminProductDetail(
        parfem_id=parfem.parfem_id,
        nazev=parfem.nazev,
        koncentrace=parfem.koncentrace,
        objem_ml=float(parfem.objem_ml),
        cena=float(parfem.cena),
        skladem=parfem.skladem,
        hodnoceni=float(parfem.hodnoceni) if parfem.hodnoceni is not None else None,
        popis=parfem.popis,
        znacka_id=parfem.znacka_id,
        kategorie_id=parfem.kategorie_id,
        znacka_nazev=r._mapping["znacka_nazev"],
        kategorie_nazev=r._mapping["kategorie_nazev"],
        urceni=r._mapping["urceni"],  # type: ignore[arg-type]
        nizka_zasoba=0 < parfem.skladem <= NIZKA_ZASOBA,
        vyprodano=parfem.skladem == 0,
        znacka=Brand.model_validate(parfem.znacka),
        kategorie=Category.model_validate(parfem.kategorie),
        posledni_pohyby=posledni,
    )


@router.get("/products", response_model=Page[AdminProductOut])
def list_products(
    q: str | None = Query(None, min_length=1, max_length=120, description="hledání v názvu"),
    znacka_id: int | None = Query(None, ge=1),
    kategorie_id: int | None = Query(None, ge=1),
    zasoba: StavZasoby | None = Query(
        None, description="skladem / nizka (≤ %d a > 0) / vyprodane" % NIZKA_ZASOBA
    ),
    sort: SortOption = Query("id_desc"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> Page[AdminProductOut]:
    """Výpis spravovaných produktů se zásobou a varovnými příznaky."""
    filters = []
    if q:
        filters.append(Parfem.nazev.like(like_pattern(q.strip()), escape="\\"))
    if znacka_id:
        filters.append(Parfem.znacka_id == znacka_id)
    if kategorie_id:
        filters.append(Parfem.kategorie_id == kategorie_id)
    if zasoba == "nizka":
        filters.extend((Parfem.skladem > 0, Parfem.skladem <= NIZKA_ZASOBA))
    elif zasoba == "vyprodane":
        filters.append(Parfem.skladem == 0)
    elif zasoba == "skladem":
        filters.append(Parfem.skladem > 0)

    total = db.execute(
        select(func.count())
        .select_from(Parfem)
        .join(Znacka, Parfem.znacka_id == Znacka.znacka_id)
        .join(Kategorie, Parfem.kategorie_id == Kategorie.kategorie_id)
        .where(*filters)
    ).scalar_one()

    radky = db.execute(
        select(
            Parfem.parfem_id,
            Parfem.nazev,
            Parfem.koncentrace,
            Parfem.objem_ml,
            Parfem.cena,
            Parfem.skladem,
            Parfem.znacka_id,
            Parfem.kategorie_id,
            Znacka.nazev.label("znacka_nazev"),
            Kategorie.nazev.label("kategorie_nazev"),
            Kategorie.urceni,
        )
        .join(Znacka, Parfem.znacka_id == Znacka.znacka_id)
        .join(Kategorie, Parfem.kategorie_id == Kategorie.kategorie_id)
        .where(*filters)
        .order_by(*_sorts(sort))
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    items = []
    for r in radky:
        m = r._mapping
        items.append(
            AdminProductOut(
                parfem_id=m["parfem_id"],
                nazev=m["nazev"],
                koncentrace=m["koncentrace"],  # type: ignore[arg-type]
                objem_ml=float(m["objem_ml"]),
                cena=float(m["cena"]),
                skladem=m["skladem"],
                znacka_id=m["znacka_id"],
                kategorie_id=m["kategorie_id"],
                znacka_nazev=m["znacka_nazev"],
                kategorie_nazev=m["kategorie_nazev"],
                urceni=m["urceni"],  # type: ignore[arg-type]
                nizka_zasoba=0 < m["skladem"] <= NIZKA_ZASOBA,
                vyprodano=m["skladem"] == 0,
            )
        )
    pages = max(1, -(-total // page_size))
    return Page(items=items, total=total, page=page, page_size=page_size, pages=pages)


def _sorts(sort: SortOption) -> tuple:
    """Každé řazení má konečnou pojistku podle parfem_id → stabilní stránkování."""
    if sort == "id_asc":
        return (Parfem.parfem_id.asc(),)
    if sort == "cena_asc":
        return (Parfem.cena.asc(), Parfem.parfem_id.asc())
    if sort == "cena_desc":
        return (Parfem.cena.desc(), Parfem.parfem_id.asc())
    if sort == "sklad_asc":
        return (Parfem.skladem.asc(), Parfem.parfem_id.asc())
    if sort == "sklad_desc":
        return (Parfem.skladem.desc(), Parfem.parfem_id.asc())
    if sort == "nazev_asc":
        return (Parfem.nazev.asc(), Parfem.parfem_id.asc())
    return (Parfem.parfem_id.desc(),)


@router.get("/products/{parfem_id}", response_model=AdminProductDetail)
def product_detail(
    parfem_id: int,
    _: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminProductDetail:
    """Detail spravovaného produktu – včetně posledních skladových pohybů."""
    return _detail(db, parfem_id)


@router.post("/products", response_model=AdminProductDetail, status_code=201)
def create_product(
    payload: AdminProductCreateRequest,
    admin: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminProductDetail:
    """Nový parfém. Zásoba se zakládá záznamem v ledgeru (typ příjem),
    takže historie zásob začíná od jedničky, ne od nicoty."""
    if db.get(Znacka, payload.znacka_id) is None:
        raise HTTPException(status_code=404, detail="Zvolená značka neexistuje.")
    if db.get(Kategorie, payload.kategorie_id) is None:
        raise HTTPException(status_code=404, detail="Zvolená kategorie neexistuje.")

    parfem = Parfem(
        znacka_id=payload.znacka_id,
        kategorie_id=payload.kategorie_id,
        nazev=payload.nazev,
        koncentrace=payload.koncentrace,
        objem_ml=payload.objem_ml,
        cena=payload.cena,
        skladem=payload.pocetni_zasoba,
        hodnoceni=None,
        popis=payload.popis,
    )
    db.add(parfem)
    db.flush()
    if payload.pocetni_zasoba > 0:
        pohyb = SkladovyPohyb(
            parfem_id=parfem.parfem_id,
            objednavka_id=None,
            typ=TypPohybu.prijem,
            uzivatel_id=admin.uzivatel_id,
            zmena=payload.pocetni_zasoba,
            stav_po=payload.pocetni_zasoba,
            poznamka="počáteční naskladnění nového produktu",
        )
        db.add(pohyb)
    db.commit()
    return _detail(db, parfem.parfem_id)


@router.patch("/products/{parfem_id}", response_model=AdminProductDetail)
def update_product(
    parfem_id: int,
    payload: AdminProductPatchRequest,
    _: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminProductDetail:
    """Úprava popisu, názvu, ceny, objemu, koncentrace či zařazení.
    Zásoba se zde nemění – ta má vlastní endpoint přes ledger.
    Změna ceny se PROMÍTNE jen do nových nákupů – staré objednávky mají
    vlastní zmrazenou jednotkovou cenu."""
    parfem = db.get(Parfem, parfem_id)
    if parfem is None:
        raise HTTPException(status_code=404, detail="Produkt nebyl nalezen.")
    if not payload.model_fields_set:
        raise HTTPException(
            status_code=400, detail="Nebylo co měnit – pošlete alespoň jedno pole."
        )
    if payload.znacka_id is not None and db.get(Znacka, payload.znacka_id) is None:
        raise HTTPException(status_code=404, detail="Zvolená značka neexistuje.")
    if payload.kategorie_id is not None and db.get(Kategorie, payload.kategorie_id) is None:
        raise HTTPException(status_code=404, detail="Zvolená kategorie neexistuje.")

    for klic in payload.model_fields_set:
        setattr(parfem, klic, getattr(payload, klic))
    db.commit()
    return _detail(db, parfem_id)


@router.post("/products/{parfem_id}/stock", response_model=AdminProductDetail)
def adjust_stock(
    parfem_id: int,
    payload: AdminStockAdjustRequest,
    admin: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminProductDetail:
    """Ruční naskladnění / vyskladnění – záměrně JEDINÁ legitimní cesta pro
    správce ke změně zásoby mimo nákup. Vždy zapíše podepsaný pohyb do
    ledgeru; bez důvodu nic neprojde, záporná zásoba je vždy odmítnuta."""
    parfem = db.execute(
        select(Parfem).where(Parfem.parfem_id == parfem_id).with_for_update()
    ).scalar_one_or_none()
    if parfem is None:
        raise HTTPException(status_code=404, detail="Produkt nebyl nalezen.")

    novy_stav = parfem.skladem + payload.zmena
    if novy_stav < 0:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Produkt má na skladě {parfem.skladem} ks – vyskladnit lze nejvýše "
                f"{parfem.skladem} ks. Změna by vedla k záporné zásobě."
            ),
        )
    if novy_stav > 65_535:  # sloupec zásoby je MySQL SMALLINT UNSIGNED
        raise HTTPException(
            status_code=409,
            detail=(
                f"Nová zásoba {novy_stav} ks by přesáhla technický limit 65 535 ks – "
                "rozdělte naskladnění na menší části."
            ),
        )

    parfem.skladem = novy_stav
    pohyb = SkladovyPohyb(
        parfem_id=parfem_id,
        objednavka_id=None,
        typ=TypPohybu.prijem if payload.zmena > 0 else TypPohybu.korekce,
        zmena=payload.zmena,
        stav_po=novy_stav,
        uzivatel_id=admin.uzivatel_id,
        poznamka=payload.dovod,
    )
    db.add(pohyb)
    db.commit()
    return _detail(db, parfem_id)


@router.get("/stock/pohyby", response_model=Page[AdminPohybOut])
def list_movements(
    parfem_id: int | None = Query(None, ge=1),
    typ: TypPohybu | None = Query(None, description="prodej / příjem / vrácení / korekce"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> Page[AdminPohybOut]:
    """Chronologicky sestupně všechny skladové pohyby (nejnovější první)."""
    filters = []
    if parfem_id:
        filters.append(SkladovyPohyb.parfem_id == parfem_id)
    if typ:
        filters.append(SkladovyPohyb.typ == typ)

    total = db.execute(
        select(func.count())
        .select_from(SkladovyPohyb)
        .join(Parfem, SkladovyPohyb.parfem_id == Parfem.parfem_id)
        .where(*filters)
    ).scalar_one()

    radky = db.execute(
        _pohyby_select()
        .where(*filters)
        .order_by(SkladovyPohyb.pohyb_id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    items = [_pohyb_out(*row._mapping.values()) for row in radky]
    pages = max(1, -(-total // page_size))
    return Page(items=items, total=total, page=page, page_size=page_size, pages=pages)
