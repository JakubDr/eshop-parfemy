"""Slovníkové výčty – značky, kategorie a způsoby dopravy (pro katalog a checkout)."""
from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Dopravce, Kategorie, Parfem, ZpusobDopravy, Znacka
from ..delivery import pobocky
from ..config import get_settings
from ..schemas import Brand, Category, ShippingMethod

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


@router.get("/shipping", response_model=list[ShippingMethod])
def list_shipping(db: Session = Depends(get_db)) -> list[ShippingMethod]:
    """Způsoby dopravy včetně dopravce a ceny – klient si vybírá jen `doprava_id`,
    částku nikdy neposílá (stejné pravidlo jako u košíku a objednávky)."""
    stmt = (
        select(
            ZpusobDopravy.doprava_id,
            ZpusobDopravy.nazev,
            ZpusobDopravy.cena,
            ZpusobDopravy.odhad_dni,
            ZpusobDopravy.sledovani,
            ZpusobDopravy.dobirka,
            Dopravce.nazev.label("dopravce_nazev"),
        )
        .join(Dopravce, ZpusobDopravy.dopravce_id == Dopravce.dopravce_id)
        .order_by(ZpusobDopravy.cena, ZpusobDopravy.doprava_id)
    )
    out: list[ShippingMethod] = []
    for r in db.execute(stmt).all():
        m = r._mapping
        out.append(
            ShippingMethod(
                doprava_id=m["doprava_id"],
                mista=pobocky(m["doprava_id"], m["nazev"]),
                demo_platby=get_settings().demo_payments,
                nazev=m["nazev"],
                cena=float(m["cena"]),
                odhad_dni=m["odhad_dni"],
                sledovani=bool(m["sledovani"]),
                dobirka=bool(m["dobirka"]),
                dopravce_nazev=m["dopravce_nazev"],
            )
        )
    return out
