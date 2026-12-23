"""
Trvalý nákupní košík – jeden na uživatele, uložený v MySQL.

Klíčové pravidlo: ceny i součty počítá VŽDY backend z databáze. Klient
posílá jen `parfem_id` a `pocet` – nic dalšího.
"""
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Kategorie, Kosik, Parfem, PolozkaKosiku, Uzivatel, Znacka, ZpusobDopravy
from ..schemas import (
    CartItemAddRequest,
    CartItemOut,
    CartItemPatchRequest,
    CartOut,
)
from ..security import get_current_user
from ..timeutil import utc_now_naive

router = APIRouter(prefix="/cart", tags=["Košík"])

_NULA = Decimal("0.00")


def _cas_now() -> datetime:
    """Na MySQL si `posledni_zmena` drží sama (ON UPDATE CURRENT_TIMESTAMP);
    na SQLite náhradu musíme nastavit čas aktivně – proto oběma cestám.
    Vrací NAIVNÍ UTC (viz app/timeutil.py)."""
    return utc_now_naive()


def _najdi_kosik(db: Session, user: Uzivatel) -> Kosik | None:
    return db.execute(
        select(Kosik).where(Kosik.uzivatel_id == user.uzivatel_id).with_for_update()
    ).scalar_one_or_none()


def _kosik_nebo_vytvor(db: Session, user: Uzivatel) -> Kosik:
    kosik = _najdi_kosik(db, user)
    if kosik is None:
        kosik = Kosik(uzivatel_id=user.uzivatel_id)
        db.add(kosik)
        db.flush()
    return kosik


def _parfem(db: Session, parfem_id: int) -> Parfem:
    parfem = db.get(Parfem, parfem_id)
    if parfem is None:
        raise HTTPException(status_code=404, detail=f"Produkt s číslem {parfem_id} jsme v katalogu nenašli.")
    return parfem


def _kosik_out(db: Session, kosik: Kosik) -> CartOut:
    """Postaví odpověď košíku – aktuální data Z DATABÁZE (ceny, sklad, jména).

    Nepoužíváme vztah `kosik.polozky` – ten může být ve session zastaralý
    (položku jsme přidali přímým INSERTem, ne přes kolekci). Vždy ptáme se
    databáze samotné.
    """
    radky = db.execute(
        select(
            PolozkaKosiku.polozka_kosiku_id,
            Parfem.parfem_id,
            Parfem.nazev,
            Znacka.nazev.label("znacka_nazev"),
            Kategorie.nazev.label("kategorie_nazev"),
            Parfem.koncentrace,
            Parfem.objem_ml,
            Parfem.cena,
            PolozkaKosiku.pocet,
            Parfem.skladem,
        )
        .join(Parfem, PolozkaKosiku.parfem_id == Parfem.parfem_id)
        .join(Znacka, Parfem.znacka_id == Znacka.znacka_id)
        .join(Kategorie, Parfem.kategorie_id == Kategorie.kategorie_id)
        .where(PolozkaKosiku.kosik_id == kosik.kosik_id)
        .order_by(PolozkaKosiku.polozka_kosiku_id)
    ).all()

    return souhrn(db, radky)


def souhrn(db: Session, radky) -> CartOut:
    if not radky:
        return CartOut(polozky=[], pocet_polozek=0, celkem_cena=0.0)

    polozky: list[CartItemOut] = []
    celkem = _NULA
    for r in radky:
        m = r._mapping
        soucet = (Decimal(m["cena"]) * m["pocet"]).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        celkem += soucet
        polozky.append(
            CartItemOut(
                polozka_id=m["polozka_kosiku_id"],
                parfem_id=m["parfem_id"],
                nazev=m["nazev"],
                znacka_nazev=m["znacka_nazev"],
                kategorie_nazev=m["kategorie_nazev"],
                koncentrace=m["koncentrace"],
                objem_ml=float(m["objem_ml"]),
                cena=float(m["cena"]),
                pocet=m["pocet"],
                soucet=float(soucet),
                skladem=m["skladem"],
            )
        )
    return CartOut(
        polozky=polozky,
        pocet_polozek=sum(p.pocet for p in polozky),
        celkem_cena=float(celkem),
        celkem_s_dopravou={
            doprava_id: float(celkem + cena)
            for doprava_id, cena in db.execute(select(ZpusobDopravy.doprava_id, ZpusobDopravy.cena))
        },
    )


@router.get("", response_model=CartOut)
def get_cart(user: Uzivatel = Depends(get_current_user), db: Session = Depends(get_db)) -> CartOut:
    """Prázdný košík vrátí prázdnou odpověď (200), ne chybu – je to běžný stav."""
    kosik = _najdi_kosik(db, user)
    if kosik is None:
        return CartOut(polozky=[], pocet_polozek=0, celkem_cena=0.0)
    return _kosik_out(db, kosik)


@router.post("/items", response_model=CartOut)
def pridej_polozku(
    payload: CartItemAddRequest,
    user: Uzivatel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartOut:
    """Přidá parfém do košíku; už existující položka se pouze navýší (UNIQUE řádek)."""
    parfem = _parfem(db, payload.parfem_id)
    kosik = _kosik_nebo_vytvor(db, user)

    # POZOR: hledame polozku SQL DOTAZEM, ne pres `kosik.polozky`. V nasi
    # testovaci nahrade je session sdilena napric requesty (bez close()) a
    # lazy kolekce muze obsahnout i stinovou (v DB uz smazanou) polozku,
    # takze by vetsveni pres next(...) mohlo vetsveni tise VYNECHAT.
    # Vlastni session aplikace je po kazdem requestu uzavrena, ale dotaz je
    # spravne vzdy – proto pouzivame select() vsude, kde rozhodujeme o zapisu.
    existujici = db.execute(
        select(PolozkaKosiku)
        .where(PolozkaKosiku.kosik_id == kosik.kosik_id)
        .where(PolozkaKosiku.parfem_id == payload.parfem_id).with_for_update()
    ).scalar_one_or_none()
    novy_pocet = (existujici.pocet if existujici else 0) + payload.pocet
    if novy_pocet > parfem.skladem:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Produkt {parfem.nazev}: na skladě je jen {parfem.skladem} ks – "
                f"do košíku lze celkem nejvýše {parfem.skladem} ks."
            ),
        )

    if existujici is not None:
        existujici.pocet = novy_pocet
    else:
        # POZOR: novy ORM objekt drzime v lokalni promenne az do commitu –
        # session ho drzi jen slabym odkazem (WeakKeyDictionary), takze by ho
        # Python muze uvolnit driv, nez flush proběhne, a commit by pak tise
        # VLOZIL NIC. Jméno proměnné nás drzi silny odkaz.
        nova_polozka = PolozkaKosiku(
            kosik_id=kosik.kosik_id,
            parfem_id=payload.parfem_id,
            pocet=payload.pocet,
        )
        db.add(nova_polozka)
    kosik.posledni_zmena = _cas_now()

    try:
        db.commit()
    except IntegrityError:
        # závody dvou požadavků na tutéž položku – druhý prohlašujeme za konflikt
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Obsah košíku se mezitím změnil. Obnovte prosím stránku.",
        ) from None
    return _kosik_out(db, kosik)


@router.patch("/items/{parfem_id}", response_model=CartOut)
def zmen_pocet(
    parfem_id: int,
    payload: CartItemPatchRequest,
    user: Uzivatel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartOut:
    """Nastaví celkový počet kusů (ne přírostek). Sleduje skladovou zásobu."""
    kosik = _najdi_kosik(db, user)
    if kosik is None:
        raise HTTPException(status_code=404, detail="Košík je zatím prázdný.")
    polozka = db.execute(
        select(PolozkaKosiku)
        .where(PolozkaKosiku.kosik_id == kosik.kosik_id)
        .where(PolozkaKosiku.parfem_id == parfem_id).with_for_update()
    ).scalar_one_or_none()
    if polozka is None:
        raise HTTPException(status_code=404, detail="Tento parfém v košíku nemáte.")

    parfem = _parfem(db, parfem_id)
    if payload.pocet > parfem.skladem:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Produkt {parfem.nazev}: na skladě je jen {parfem.skladem} ks – "
                f"počet kusů lze nastavit maximálně {parfem.skladem}."
            ),
        )
    polozka.pocet = payload.pocet
    kosik.posledni_zmena = _cas_now()
    db.commit()
    return _kosik_out(db, kosik)


@router.delete("/items/{parfem_id}", status_code=204)
def odeber_polozku(
    parfem_id: int,
    user: Uzivatel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Odstraní položku z košíku. 204 = úspěch bez těla odpovědi."""
    kosik = _najdi_kosik(db, user)
    if kosik is None:
        raise HTTPException(status_code=404, detail="Košík je zatím prázdný.")
    polozka = db.execute(
        select(PolozkaKosiku)
        .where(PolozkaKosiku.kosik_id == kosik.kosik_id)
        .where(PolozkaKosiku.parfem_id == parfem_id).with_for_update()
    ).scalar_one_or_none()
    if polozka is None:
        raise HTTPException(status_code=404, detail="Tento parfém v košíku nemáte.")
    db.delete(polozka)
    kosik.posledni_zmena = _cas_now()
    db.commit()
    return None
