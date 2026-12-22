"""
Administrace zákazníků (fáze 7).

Pravidla hlídaná na backendu:
- přístup pouze administrátorům (`get_current_admin` na KAŽDÉ routě),
- zákazníkovi nikdy nezobrazujeme hash/heslo – žádný takový sloupec ani
  neopouští databázi,
- deaktivace účtu okamžitě zabíjí i dříve vydané tokeny (get_current_user
  ověřuje `uzivatel.aktivni` při každém požadavku),
- vlastní účet ani poslední aktivní administrátor NEMOHOU být deaktivováni,
- fyzické mazání zákazníků s historií objednávek se nedělá – databázové
  FK (RESTRICT) by to stejně neumožnila a historické objednávky musí zůstat.
"""
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Objednavka, PolozkaObjednavky, StavObjednavky, Uzivatel, UzivatelRole, Zakaznik
from ..schemas import (
    AdminZakaznikDetail,
    AdminZakaznikEditRequest,
    AdminZakaznikOut,
    OrderBrief,
    Page,
)
from ..security import get_current_admin
from ._search import like_pattern

router = APIRouter(prefix="/admin/customers", tags=["Administrace – zákazníci"])

SortOption = Literal[
    "registrace_desc",
    "registrace_asc",
    "jmeno_asc",
    "obrat_desc",
    "objednavky_desc",
]

_NESTORNOVANO = Objednavka.stav != StavObjednavky.stornovana

_HODNOTA_NESTORNOVANYCH = func.coalesce(
    func.sum(case((_NESTORNOVANO, Objednavka.celkova_cena), else_=0)), 0.0
)
_POCET_OBJEDNAVEK = func.count(Objednavka.objednavka_id)


def _filters(q: str | None) -> list:
    """Filtr podle jména / příjmení / e-mailu – LIKE s escapovaným vstupem."""
    if not q:
        return []
    vzor = like_pattern(q.strip())
    return [
        func.lower(Zakaznik.jmeno).like(vzor)
        | func.lower(Zakaznik.prijmeni).like(vzor)
        | func.lower(Zakaznik.email).like(vzor)
    ]


def _sorts(sort: SortOption) -> tuple:
    """Řazení vždy s pojistkou podle zakaznik_id kvůli stabilnímu stránkování."""
    if sort == "registrace_asc":
        return (Zakaznik.registrace.asc(), Zakaznik.zakaznik_id.asc())
    if sort == "jmeno_asc":
        return (Zakaznik.jmeno.asc(), Zakaznik.prijmeni.asc(), Zakaznik.zakaznik_id.asc())
    if sort == "obrat_desc":
        return (_HODNOTA_NESTORNOVANYCH.desc(), Zakaznik.zakaznik_id.asc())
    if sort == "objednavky_desc":
        return (_POCET_OBJEDNAVEK.desc(), Zakaznik.zakaznik_id.asc())
    return (Zakaznik.registrace.desc(), Zakaznik.zakaznik_id.desc())


def _zakaznik_out(
    zakaznik_id: int,
    jmeno: str,
    prijmeni: str,
    email: str,
    telefon: str | None,
    registrace: datetime,
    aktivni: int,
    ucet_aktivni: int | None,
    pocet_objednavek: int,
    hodnota: float,
) -> AdminZakaznikOut:
    return AdminZakaznikOut(
        zakaznik_id=zakaznik_id,
        jmeno=jmeno,
        prijmeni=prijmeni,
        email=email,
        telefon=telefon,
        registrace=registrace.isoformat(),
        aktivni=bool(aktivni),
        ma_uctet=ucet_aktivni is not None,
        ucet_aktivni=None if ucet_aktivni is None else bool(ucet_aktivni),
        pocet_objednavek=int(pocet_objednavek),
        hodnota_nestornovanych=float(hodnota),
    )


def _spolecny_zaklad(filtry: list):
    """Zákazník LEFT JOIN účet LEFT JOIN objednávky – agregace počtu/tržeb.
    LEFT JOIN y: zákazník bez účtu i bez nákupů musí zůstat ve výpisu."""
    return (
        select(
            Zakaznik.zakaznik_id,
            Zakaznik.jmeno,
            Zakaznik.prijmeni,
            Zakaznik.email,
            Zakaznik.telefon,
            Zakaznik.registrace,
            Zakaznik.aktivni,
            Uzivatel.aktivni.label("ucet_aktivni"),
            _POCET_OBJEDNAVEK.label("pocet_objednavek"),
            _HODNOTA_NESTORNOVANYCH.label("hodnota"),
        )
        .outerjoin(Uzivatel, Uzivatel.zakaznik_id == Zakaznik.zakaznik_id)
        .outerjoin(Objednavka, Objednavka.zakaznik_id == Zakaznik.zakaznik_id)
        .where(*filtry)
        .group_by(
            Zakaznik.zakaznik_id,
            Zakaznik.jmeno,
            Zakaznik.prijmeni,
            Zakaznik.email,
            Zakaznik.telefon,
            Zakaznik.registrace,
            Zakaznik.aktivni,
            Uzivatel.aktivni,
        )
    )


@router.get("", response_model=Page[AdminZakaznikOut])
def list_customers(
    q: str | None = Query(None, min_length=1, max_length=120, description="jméno, příjmení nebo e-mail"),
    sort: SortOption = Query("registrace_desc", description="Způsob řazení"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> Page[AdminZakaznikOut]:
    """Stránkovaný výpis zákazníků včetně počtu objednávek a hodnoty
    nestornovaných objednávek (stornované se do hodnoty nezapočítávají)."""
    filtry = _filters(q)
    total = db.execute(
        select(func.count(func.distinct(Zakaznik.zakaznik_id)))
        .outerjoin(Uzivatel, Uzivatel.zakaznik_id == Zakaznik.zakaznik_id)
        .outerjoin(Objednavka, Objednavka.zakaznik_id == Zakaznik.zakaznik_id)
        .where(*filtry)
    ).scalar_one()

    rows = db.execute(
        _spolecny_zaklad(filtry)
        .order_by(*_sorts(sort))
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    # sloupeců je přesně 10 ve stejném pořadí jako parametry _zakaznik_out
    items = [_zakaznik_out(*list(r._mapping.values())) for r in rows]
    pages = max(1, -(-total // page_size))
    return Page(items=items, total=total, page=page, page_size=page_size, pages=pages)


def _detail(db: Session, zakaznik_id: int) -> AdminZakaznikDetail:
    """Detail zákazníka + jeho objednávky (včetně stornovaných – historie)."""
    zakaznik = db.get(Zakaznik, zakaznik_id)
    if zakaznik is None:
        raise HTTPException(status_code=404, detail="Zákazník nebyl nalezen.")
    ucet = db.execute(
        select(Uzivatel).where(Uzivatel.zakaznik_id == zakaznik_id)
    ).scalar_one_or_none()

    # objednávky + kusovky z položek: jeden GROUP BY nad ORDER + POLozkami by
    # násobil celkovou cenu počtem kusů, proto kusy spočítáme zvlášť.
    radky = db.execute(
        select(
            Objednavka.objednavka_id,
            Objednavka.vytvoreno,
            Objednavka.stav,
            Objednavka.celkova_cena,
        )
        .where(Objednavka.zakaznik_id == zakaznik_id)
        .order_by(Objednavka.objednavka_id.desc())
    ).all()

    ids = [r._mapping["objednavka_id"] for r in radky]
    kusy: dict[int, int] = {}
    if ids:
        for row in db.execute(
            select(
                PolozkaObjednavky.objednavka_id,
                func.coalesce(func.sum(PolozkaObjednavky.pocet), 0).label("kusy"),
            )
            .where(PolozkaObjednavky.objednavka_id.in_(ids))
            .group_by(PolozkaObjednavky.objednavka_id)
        ).all():
            kusy[row._mapping["objednavka_id"]] = int(row._mapping["kusy"])

    briefs = [
        OrderBrief(
            objednavka_id=r._mapping["objednavka_id"],
            vytvoreno=r._mapping["vytvoreno"].isoformat(),
            stav=r._mapping["stav"],
            celkova_cena=float(r._mapping["celkova_cena"]),
            pocet_polozek=kusy.get(r._mapping["objednavka_id"], 0),
        )
        for r in radky
    ]

    hodnota = sum(b.celkova_cena for b in briefs if b.stav != StavObjednavky.stornovana)
    out = _zakaznik_out(
        zakaznik.zakaznik_id,
        zakaznik.jmeno,
        zakaznik.prijmeni,
        zakaznik.email,
        zakaznik.telefon,
        zakaznik.registrace,
        zakaznik.aktivni,
        ucet.aktivni if ucet is not None else None,
        len(briefs),
        hodnota,
    )
    return AdminZakaznikDetail(zakaznik=out, objednavky=briefs)


@router.get("/{zakaznik_id}", response_model=AdminZakaznikDetail)
def customer_detail(
    zakaznik_id: int,
    _: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminZakaznikDetail:
    """Detail zákazníka – profil + kompletní historie jeho objednávek."""
    return _detail(db, zakaznik_id)


@router.patch("/{zakaznik_id}", response_model=AdminZakaznikDetail)
def update_customer(
    zakaznik_id: int,
    payload: AdminZakaznikEditRequest,
    _: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminZakaznikDetail:
    """Upravit lze jen jméno, příjmení a telefon. E-mail, role ani aktivace
    se tímhle rozhraním měnit nedají."""
    zakaznik = db.get(Zakaznik, zakaznik_id)
    if zakaznik is None:
        raise HTTPException(status_code=404, detail="Zákazník nebyl nalezen.")
    if not payload.model_fields_set:
        raise HTTPException(
            status_code=400, detail="Nebylo co měnit – pošlete alespoň jedno pole."
        )
    for klic in payload.model_fields_set:
        setattr(zakaznik, klic, getattr(payload, klic))
    db.commit()
    return _detail(db, zakaznik_id)


def _ucet_pro_zakaznika(db: Session, zakaznik_id: int) -> Uzivatel | None:
    return db.execute(
        select(Uzivatel).where(Uzivatel.zakaznik_id == zakaznik_id)
    ).scalar_one_or_none()


@router.post("/{zakaznik_id}/deactivate", response_model=AdminZakaznikDetail)
def deactivate_customer(
    zakaznik_id: int,
    admin: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminZakaznikDetail:
    """Deaktivace zákazníka i jeho účtu. Okamžitě tím přestávají platit
    dříve vydané tokeny (každý požadavek ověřuje `uzivatel.aktivni` v DB).

    Chráněno proti: vlastnímu účtu (admin si nemůže vypnout sám sebe) a
    poslednímu aktivnímu administrátorovi (aby administrace nesmazla sama
    sebe)."""
    zakaznik = db.get(Zakaznik, zakaznik_id)
    if zakaznik is None:
        raise HTTPException(status_code=404, detail="Zákazník nebyl nalezen.")
    ucet = _ucet_pro_zakaznika(db, zakaznik_id)
    if ucet is not None and ucet.uzivatel_id == admin.uzivatel_id:
        raise HTTPException(
            status_code=409, detail="Nemůžete deaktivovat vlastní administrátorský účet."
        )
    if ucet is not None and ucet.role == UzivatelRole.admin and ucet.aktivni == 1:
        aktivnich_adminu = db.execute(
            select(func.count())
            .select_from(Uzivatel)
            .where(Uzivatel.role == UzivatelRole.admin, Uzivatel.aktivni == 1)
        ).scalar_one()
        if aktivnich_adminu <= 1:
            raise HTTPException(
                status_code=409,
                detail="Nelze deaktivovat posledního aktivního administrátora.",
            )
    zakaznik.aktivni = 0
    if ucet is not None:
        ucet.aktivni = 0
    db.commit()
    return _detail(db, zakaznik_id)


@router.post("/{zakaznik_id}/activate", response_model=AdminZakaznikDetail)
def activate_customer(
    zakaznik_id: int,
    _: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminZakaznikDetail:
    """Opětovná aktivace profilu i účtu (pokud účet existuje)."""
    zakaznik = db.get(Zakaznik, zakaznik_id)
    if zakaznik is None:
        raise HTTPException(status_code=404, detail="Zákazník nebyl nalezen.")
    ucet = _ucet_pro_zakaznika(db, zakaznik_id)
    zakaznik.aktivni = 1
    if ucet is not None:
        ucet.aktivni = 1
    db.commit()
    return _detail(db, zakaznik_id)
