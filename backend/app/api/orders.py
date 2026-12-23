"""
Zákaznické objednávky – transakční checkout nad košíkem.

Pravidla (hlídána výhradně zde na backendu):
- Ceny produktů i cena dopravy se PŘÍSNĚ přebírají z databáže v okamžiku
  vytvoření objednávky – klient neposílá žádnou částku, které by šlo věřit.
- Celá operace proběhne v JEDNÉ transakci: objednávka → položky → platba →
  sklad → ledger → historie → vyprázdnění košíku. Jakákoli chyba = rollback.
- Idempotency klíč (UUID od klienta) zajišťuje, že opakované odeslání
  nevytvoří druhou objednávku – vrátí se táž.
- Na MySQL se řádky produktů zamykají `SELECT ... FOR UPDATE`; SQLite toto
  neumí (unit testy proto nemohou ověřit chování při reálném závodění –
  pokryto alespoň sériově + integračními testy).
"""
from datetime import datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from secrets import compare_digest, token_hex
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..outbox import zarad
from ..delivery import pobocky
from ..models import (
    HistorieObjednavky,
    Kosik,
    MetodaPlatby,
    Objednavka,
    Parfem,
    Platba,
    PolozkaObjednavky,
    PolozkaKosiku,
    SkladovyPohyb,
    StavObjednavky,
    StavPlatby,
    TypPohybu,
    Uzivatel,
    Zakaznik,
    Znacka,
    ZpusobDopravy,
)
from ..schemas import (
    HistorieOut,
    OrderBrief,
    OrderCreateRequest,
    OrderDetail,
    OrderItemOut,
    PlatbaOut,
)
from ..security import get_current_user
from ..timeutil import utc_now_naive
from . import guest

router = APIRouter(prefix="/orders", tags=["Objednávky"])

_VYTVORENI = "Objednávka vytvořena zákazníkem z košíku."
_NULA = Decimal("0.00")
_KRAJ_ = Decimal("0.01")


def _round2(hodnota: Decimal) -> Decimal:
    return hodnota.quantize(_KRAJ_, rounding=ROUND_HALF_UP)


def _detail(db: Session, o: Objednavka) -> OrderDetail:
    """Kompletní odpověď objednávky – položky JOINOVANÉ na názvy, ale
    CENY berou striktně z historických sloupců objednávky."""
    radky = db.execute(
        select(
            PolozkaObjednavky.polozka_id,
            Parfem.parfem_id,
            Parfem.nazev,
            Znacka.nazev.label("znacka_nazev"),
            PolozkaObjednavky.cena_za_kus,
            PolozkaObjednavky.sleva_procent,
            PolozkaObjednavky.pocet,
        )
        .join(Parfem, PolozkaObjednavky.parfem_id == Parfem.parfem_id)
        .join(Znacka, Parfem.znacka_id == Znacka.znacka_id)
        .where(PolozkaObjednavky.objednavka_id == o.objednavka_id)
        .order_by(PolozkaObjednavky.polozka_id)
    ).all()

    polozky: list[OrderItemOut] = []
    for r in radky:
        m = r._mapping
        zaklad = Decimal(m["cena_za_kus"]) * m["pocet"]
        soucet = _round2(zaklad * (Decimal("1") - m["sleva_procent"] / Decimal("100")))
        polozky.append(
            OrderItemOut(
                polozka_id=m["polozka_id"],
                parfem_id=m["parfem_id"],
                nazev=m["nazev"],
                znacka_nazev=m["znacka_nazev"],
                cena_za_kus=float(m["cena_za_kus"]),
                sleva_procent=float(m["sleva_procent"]),
                pocet=m["pocet"],
                soucet=float(soucet),
            )
        )

    platba_out = None
    if o.platba is not None:
        platba_out = PlatbaOut(
            platba_id=o.platba.platba_id,
            metoda=o.platba.metoda,
            castka=float(o.platba.castka),
            stav=o.platba.stav,
            datum_platby=o.platba.datum_platby.isoformat() if o.platba.datum_platby else None,
            transakce=o.platba.transakce,
        )

    historie = [
        HistorieOut(
            historie_id=h.historie_id,
            stav_od=h.stav_od,
            stav_do=h.stav_do,
            cas=h.cas.isoformat(),
            uzivatel_id=h.uzivatel_id,
            poznamka=_VYTVORENI if h.poznamka == "vytvorena zakaznikem z kosiku" else h.poznamka,
        )
        for h in o.historie
    ]

    nakup = o.nakup or {}
    return OrderDetail(
        host="pristup" in nakup,
        misto=nakup.get("misto"),
        kontakt=nakup.get("kontakt"),
        simulace=nakup.get("simulace", False),
        rezervace_do=nakup.get("rezervace_do"),
        lze_simulovat=bool(nakup.get("simulace") and get_settings().demo_payments
                           and o.stav == StavObjednavky.nova and not po_lhute(o)),
        objednavka_id=o.objednavka_id,
        zakaznik_id=o.zakaznik_id,
        stav=o.stav,
        vytvoreno=o.vytvoreno.isoformat(),
        celkova_cena=float(o.celkova_cena),
        cena_dopravy=float(o.cena_dopravy),
        dorucovaci_ulice=o.dorucovaci_ulice,
        dorucovaci_mesto=o.dorucovaci_mesto,
        dorucovaci_psc=o.dorucovaci_psc,
        dorucovaci_zeme=o.dorucovaci_zeme,
        poznamka=o.poznamka,
        tracking_kod=o.tracking_kod,
        doprava_nazev=o.doprava.nazev,
        dopravce_nazev=o.doprava.dopravce.nazev,
        platba=platba_out,
        polozky=polozky,
        historie=historie,
    )


@router.post("", response_model=OrderDetail, status_code=201)
def checkout(
    payload: OrderCreateRequest,
    response: Response,
    user: Uzivatel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderDetail:
    """Vytvoří objednávku z košíku. Komplet přepočítaná cena na backendu.

    Idempotentní: se stejným `idempotency_klic` se vrací již existující
    objednávka (HTTP 200), nikoli duplikát.
    """
    # Zamkneme i položky. Běžné selectin čtení v REPEATABLE READ by po
    # čekání na druhou kartu mohlo vrátit již zakoupený obsah košíku.
    kosik = db.scalar(
        select(Kosik).where(Kosik.uzivatel_id == user.uzivatel_id).with_for_update()
    )
    polozky = [] if kosik is None else db.scalars(
        select(PolozkaKosiku)
        .where(PolozkaKosiku.kosik_id == kosik.kosik_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).all()

    vlastni_objednavka = select(Objednavka).where(
        Objednavka.idempotency_klic == payload.idempotency_klic,
        Objednavka.zakaznik_id == user.zakaznik_id,
    )
    if not polozky:
        # Nový snapshot zahrne i detail právě dokončeného souběžného nákupu.
        db.rollback()
    existujici = db.scalar(vlastni_objednavka)
    if existujici is not None:
        response.status_code = 200
        return _detail(db, existujici)
    if not polozky:
        raise HTTPException(status_code=409, detail="Košík je prázdný – přidejte prosím zboží.")

    return vytvor(db, payload, response, polozky, kosik, user, vlastni_objednavka)


def po_lhute(o: Objednavka) -> bool:
    do = (o.nakup or {}).get("rezervace_do")
    return bool(do and utc_now_naive() >= datetime.fromisoformat(do))


def over_hosta(o: Objednavka | None, request: Request, otisk: str | None = None):
    data = o.nakup if o else None
    if (not data or "pristup" not in data
            or not compare_digest(data["pristup"], otisk or guest.otisk(request.cookies.get("velora_doklad", "")))
            or utc_now_naive() >= datetime.fromisoformat(data["pristup_do"])):
        raise HTTPException(404, "Objednávka není dostupná nebo vypršela platnost přístupu.")


@guest.router.get("/orders/{oid}")
def potvrzeni(oid: int, request: Request, db: Session = Depends(get_db)) -> OrderDetail:
    o = db.get(Objednavka, oid)
    over_hosta(o, request)
    return _detail(db, o)


@guest.router.post("/orders", status_code=201)
def host_checkout(payload: OrderCreateRequest, request: Request, response: Response,
                  db: Session = Depends(get_db)) -> OrderDetail:
    kosik = guest.najdi(request, db)
    if not kosik:
        raise HTTPException(409, "Platnost košíku vypršela.")
    stmt = select(Objednavka).where(Objednavka.idempotency_klic == payload.idempotency_klic)
    puvodni = db.scalar(stmt)
    if not puvodni:
        # Limit potvrdí vlastní transakci. Před checkoutem znovu zamknout
        # aktuální košík a ověřit, zda mezitím nedoběhl stejný nákup.
        guest.limit(db, request, "nakup", 5)
        kosik = guest.najdi(request, db)
        if not kosik:
            raise HTTPException(409, "Platnost košíku vypršela.")
        puvodni = db.scalar(stmt)
    if puvodni:
        doklad = guest.potvrdit(request, response, puvodni.objednavka_id, payload.idempotency_klic)
        over_hosta(puvodni, request, doklad)
        response.status_code = 200
        return _detail(db, puvodni)
    if not kosik.obsah:
        raise HTTPException(409, "Košík je prázdný.")
    if not payload.kontakt:
        raise HTTPException(422, "Vyplňte kontaktní údaje hosta.")
    if sum(kosik.obsah.values()) > 10:
        raise HTTPException(409, "Bez registrace můžete koupit nejvýše 10 kusů najednou.")
    polozky = [PolozkaKosiku(parfem_id=int(k), pocet=v) for k, v in kosik.obsah.items()]
    return vytvor(db, payload, response, polozky, kosik, None, stmt, request)


def vytvor(db, payload, response, polozky, kosik, user, vlastni_objednavka, request=None):
    # 3) doprava z DB (historická cena se zmrazí do objednávky)
    doprava = db.get(ZpusobDopravy, payload.doprava_id, with_for_update={"read": True})
    if doprava is None:
        raise HTTPException(status_code=404, detail="Zvolený způsob dopravy není v nabídce – vyberte prosím jiný.")

    if payload.platba_metoda == MetodaPlatby.dobirka and not doprava.dobirka:
        raise HTTPException(status_code=409, detail="Zvolený způsob dopravy neumožňuje platbu dobírkou.")

    mista = pobocky(doprava.doprava_id, doprava.nazev)
    misto = next((m for m in mista if m["id"] == payload.misto_id), None)
    if (mista or payload.misto_id is not None) and not misto:
        raise HTTPException(422, "Vyberte platné výdejní místo pro zvolenou dopravu.")
    if payload.platba_metoda == MetodaPlatby.hotovost and "osobní odběr" not in doprava.nazev.lower():
        raise HTTPException(409, "Hotovost lze zvolit jen při osobním odběru.")
    if misto:
        payload = payload.model_copy(update=dict(dorucovaci_ulice=misto["ulice"],
            dorucovaci_mesto=misto["mesto"], dorucovaci_psc=misto["psc"], dorucovaci_zeme="CZ"))
    kontakt = payload.kontakt.model_dump() if payload.kontakt else {
        k: getattr(user.zakaznik, k) for k in ("jmeno", "prijmeni", "telefon", "email")}
    if misto and not kontakt["telefon"]:
        raise HTTPException(422, [{"loc": ["body", "kontakt", "telefon"], "msg": "Pro vyzvednutí zásilky zadejte telefon."}])
    demo = get_settings().demo_payments and payload.platba_metoda == MetodaPlatby.platebni_karta
    nakup = dict(kontakt=kontakt, misto=misto, simulace=demo)
    now = utc_now_naive()
    if payload.platba_metoda in (MetodaPlatby.bankovni_prevod, MetodaPlatby.platebni_karta):
        lhuta = timedelta(minutes=30) if demo else timedelta(hours=24)
        nakup["rezervace_do"] = (now + lhuta).isoformat()
    if not user:
        nakup["pristup_do"] = (now + timedelta(hours=1)).isoformat()

    # 4) zamknout řádky produktů (MySQL FOR UPDATE; SQLite zámek neumí)
    parfem_ids = [p.parfem_id for p in polozky]
    lock_stmt = select(Parfem).where(Parfem.parfem_id.in_(parfem_ids))
    if db.bind and db.bind.dialect.name == "mysql":
        lock_stmt = lock_stmt.order_by(Parfem.parfem_id).with_for_update().execution_options(populate_existing=True)
    parfemy = {p.parfem_id: p for p in db.execute(lock_stmt).scalars()}

    # 5 + 6) ověření zásoby + výpočet cen Z DB (nikoli ze vstupu)
    polozky_vstupy = []
    celkem = _NULA
    for polozka in polozky:
        parfem = parfemy.get(polozka.parfem_id)
        if parfem is None:
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail=f"Produkt {polozka.parfem_id} už bohužel není v nabídce – obnovte prosím košík.",
            )
        if polozka.pocet > parfem.skladem:
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Produkt {parfem.nazev}: na skladě je právě {parfem.skladem} ks – "
                    f"upravte prosím počet kusů (požadováno {polozka.pocet} ks)."
                ),
            )
        soucet = _round2(Decimal(parfem.cena) * polozka.pocet)
        celkem += soucet
        polozky_vstupy.append((parfem, polozka.pocet, soucet))

    cena_dopravy = _round2(Decimal(doprava.cena))
    celkem = _round2(celkem + cena_dopravy)
    if celkem > Decimal("99999999.99"):
        raise HTTPException(status_code=409, detail="Hodnota objednávky je příliš vysoká. Rozdělte prosím nákup.")

    try:
        # 7) objednávka
        if user:
            zakaznik = user.zakaznik
        else:
            # Povinný FK a unikátní e-mail. Skutečný kontakt je jen ve snímku.
            zakaznik = Zakaznik(jmeno="Host", prijmeni="bez účtu", aktivni=0,
                                email=f"{token_hex(20)}@guest.invalid")
            db.add(zakaznik)
            db.flush()
        objednavka = Objednavka(
            nakup=nakup,
            zakaznik_id=zakaznik.zakaznik_id,
            doprava_id=doprava.doprava_id,
            stav=StavObjednavky.nova,
            celkova_cena=celkem,
            cena_dopravy=cena_dopravy,
            dorucovaci_ulice=payload.dorucovaci_ulice.strip(),
            dorucovaci_mesto=payload.dorucovaci_mesto.strip(),
            dorucovaci_psc=payload.dorucovaci_psc.strip(),
            dorucovaci_zeme=payload.dorucovaci_zeme,
            poznamka=payload.poznamka,
            idempotency_klic=payload.idempotency_klic,
        )
        db.add(objednavka)
        db.flush()  # potřebujeme objednavka_id pro položky/platbu/pohyby

        if not user:
            doklad = guest.potvrdit(request, response, objednavka.objednavka_id, payload.idempotency_klic)
            objednavka.nakup = {**nakup, "pristup": doklad}

        # 8) položky s HISTORICKÝMI cenami (vysíláné množství + zmrazená cena)
        # 9) platba začíná ve stavu čekající i při povolené simulaci
        # 10 + 11) sklad + ledger
        # POZOR pravidelne: nove ORM objekty musime drzet v lokalni promenne
        # az po commit – session je drzi jen slabym odkazem, takže je Python
        # muze uvolnit driv, nez flush proběhne (tichy ztrata zapisu). Proto
        # nikde nikdy nepouzijame `db.add(Model(...))` primo uvnitr volani.
        for parfem, pocet, _soucet in polozky_vstupy:
            nova_polozka = PolozkaObjednavky(
                objednavka_id=objednavka.objednavka_id,
                parfem_id=parfem.parfem_id,
                pocet=pocet,
                cena_za_kus=parfem.cena,
                sleva_procent=Decimal("0.00"),
            )
            db.add(nova_polozka)
            parfem.skladem = parfem.skladem - pocet
            pohyb = SkladovyPohyb(
                parfem_id=parfem.parfem_id,
                objednavka_id=objednavka.objednavka_id,
                typ=TypPohybu.prodej,
                zmena=-pocet,
                stav_po=parfem.skladem,
                uzivatel_id=user.uzivatel_id if user else None,
                poznamka=f"vytvoreni objednávky #{objednavka.objednavka_id}",
            )
            db.add(pohyb)

        platba = Platba(
            objednavka_id=objednavka.objednavka_id,
            metoda=payload.platba_metoda,
            castka=celkem,
            stav=StavPlatby.cekajici,
            datum_platby=None,
            transakce=None,
        )
        db.add(platba)

        # 12) historie – počáteční záznam (stav_od None → nova)
        prvni_stav = HistorieObjednavky(
            objednavka_id=objednavka.objednavka_id,
            stav_od=None,
            stav_do=StavObjednavky.nova,
            uzivatel_id=user.uzivatel_id if user else None,
            poznamka=_VYTVORENI,
        )
        db.add(prvni_stav)

        # 13) vyprázdnit košík (řádek košíku zůstává – prázdný košík)
        if user:
            for polozka in polozky:
                db.delete(polozka)
            kosik.posledni_zmena = utc_now_naive()
        else:
            kosik.obsah = {}

        # 14) potvrzení transakce
        zarad(db, "prijeti-objednavky", objednavka=objednavka.objednavka_id)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        # závod se stejným idempotency klíčem – druhý POŽADAVEK vyhrál,
        # my mu vrátíme jeho výsledek (ne duplikát). Pokud ale klíč patří
        # cizímu účtu (globálně unikátní index), musíme zamítnout bez
        # jakéhokoli prozrazení cizích dat.
        db.rollback()
        existujici = db.scalar(vlastni_objednavka)
        if existujici is not None and user:
            response.status_code = 200
            return _detail(db, existujici)
        raise HTTPException(
            status_code=409,
            detail=(
                "Odeslání objednávky se nepodařilo dokončit – zkuste to prosím znovu."
            ),
        ) from None

    db.refresh(objednavka)
    return _detail(db, objednavka)


@router.get("", response_model=list[OrderBrief])
def my_orders(
    user: Uzivatel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[OrderBrief]:
    """Historie objednávek přihlášeného zákazníka (sestavujícího i administrátora
    zde zajímá jen jeho vlastní nákup – admin má vlastní přehled v /api/admin/orders)."""
    radky = db.execute(
        select(
            Objednavka.objednavka_id,
            Objednavka.vytvoreno,
            Objednavka.stav,
            Objednavka.celkova_cena,
            func.coalesce(func.sum(PolozkaObjednavky.pocet), 0).label("pocet_kusu"),
        )
        .outerjoin(PolozkaObjednavky, Objednavka.objednavka_id == PolozkaObjednavky.objednavka_id)
        .where(Objednavka.zakaznik_id == user.zakaznik_id)
        .group_by(Objednavka.objednavka_id, Objednavka.vytvoreno, Objednavka.stav, Objednavka.celkova_cena)
        .order_by(Objednavka.vytvoreno.desc(), Objednavka.objednavka_id.desc())
    ).all()
    return [
        OrderBrief(
            objednavka_id=r._mapping["objednavka_id"],
            vytvoreno=r._mapping["vytvoreno"].isoformat(),
            stav=r._mapping["stav"],
            celkova_cena=float(r._mapping["celkova_cena"]),
            pocet_polozek=int(r._mapping["pocet_kusu"]),
        )
        for r in radky
    ]


@router.get("/{objednavka_id}", response_model=OrderDetail)
def my_order_detail(
    objednavka_id: int,
    user: Uzivatel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderDetail:
    """Detail objednávky – smí ji vidět pouze její vlastník (ne administrátor).

    Cizí objednávka vrací 404 (ne 403), aby existence cizího ID nebyla
    prozrazována.
    """
    objednavka = db.get(Objednavka, objednavka_id)
    if objednavka is None:
        raise HTTPException(status_code=404, detail="Objednávka nebyla nalezena.")
    if objednavka.zakaznik_id != user.zakaznik_id:
        raise HTTPException(status_code=404, detail="Objednávka nebyla nalezena.")
    return _detail(db, objednavka)



class Pokus(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vysledek: Literal["uspech", "zamitnuti", "zruseni"]
    historie_id: int


@router.post("/{oid}/simulation")
def simulace(oid: int, payload: Pokus, user: Uzivatel = Depends(get_current_user),
             db: Session = Depends(get_db)) -> OrderDetail:
    return proved(db, oid, payload, user=user)


@guest.router.post("/orders/{oid}/simulation")
def simulace_hosta(oid: int, payload: Pokus, request: Request,
                   db: Session = Depends(get_db)) -> OrderDetail:
    return proved(db, oid, payload, request=request)


def proved(db, oid, payload, user=None, request=None):
    if not get_settings().demo_payments:
        raise HTTPException(404, "Simulace je vypnutá.")
    # Stejné pořadí zámků jako u storna. Historie identifikuje verzi pokusu.
    o = db.get(Objednavka, oid, with_for_update=True, populate_existing=True)
    if user:
        if not o or o.zakaznik_id != user.zakaznik_id or (o.nakup or {}).get("pristup"):
            raise HTTPException(404, "Objednávka nebyla nalezena.")
    else:
        over_hosta(o, request)
    p = db.scalar(select(Platba).where(Platba.objednavka_id == oid)
                  .with_for_update().execution_options(populate_existing=True))
    posledni = db.scalar(select(HistorieObjednavky.historie_id)
                         .where(HistorieObjednavky.objednavka_id == oid)
                         .order_by(HistorieObjednavky.historie_id.desc()).limit(1).with_for_update())
    if (not (o.nakup or {}).get("simulace") or po_lhute(o) or o.stav != StavObjednavky.nova
            or not p or p.metoda != MetodaPlatby.platebni_karta or p.castka != o.celkova_cena
            or p.stav not in (StavPlatby.cekajici, StavPlatby.odmitnuta)
            or posledni != payload.historie_id):
        raise HTTPException(409, "Tento pokus již nelze provést. Obnovte detail objednávky.")
    if payload.vysledek == "uspech":
        p.stav = StavPlatby.zaplacena
        p.datum_platby = utc_now_naive()
        p.transakce = f"DEMO-{oid}-{posledni}"
        o.stav = StavObjednavky.zaplacena
        zarad(db, "potvrzeni-demonstracni-platby", objednavka=oid)
        zprava = "úspěšná"
    else:
        p.stav = StavPlatby.odmitnuta
        zprava = "zrušena" if payload.vysledek == "zruseni" else "zamítnuta"
    db.add(HistorieObjednavky(objednavka_id=oid, stav_od=StavObjednavky.nova, stav_do=o.stav,
                              uzivatel_id=user.uzivatel_id if user else None,
                              poznamka=f"Demo platba – {zprava}."))
    db.commit()
    db.refresh(o)
    return _detail(db, o)
