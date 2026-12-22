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
from decimal import ROUND_HALF_UP, Decimal

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import (
    HistorieObjednavky,
    Kosik,
    MetodaPlatby,
    Objednavka,
    Parfem,
    Platba,
    PolozkaObjednavky,
    SkladovyPohyb,
    StavObjednavky,
    StavPlatby,
    TypPohybu,
    Uzivatel,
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

router = APIRouter(prefix="/orders", tags=["Objednávky"])

_VYTVORENI = "Objednávka vytvořena zákazníkem z košíku."
_NULA = Decimal("0.00")
_KRAJ_ = Decimal("0.01")


def _round2(hodnota: Decimal) -> Decimal:
    return hodnota.quantize(_KRAJ_, rounding=ROUND_HALF_UP)


def _kosik_s_polozkami(db: Session, user: Uzivatel) -> Kosik | None:
    """Košík pouze pokud skutečně obsahuje položky (prázdný košík ≠ nákup)."""
    return db.execute(
        select(Kosik)
        .where(Kosik.uzivatel_id == user.uzivatel_id)
        .where(Kosik.polozky.any())
    ).scalar_one_or_none()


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

    return OrderDetail(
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
    # 1) idempotency – opakovaný požadavek musí vrátit táž data.
    #    Klíč je VŽDY ověřen jen vůči objednávkám PRIHLÁŠENÉHO zákazníka –
    #    nikdy bychom nesměli vrátit cizí objednávku jen proto, že trefíme
    #    jeho klíč (globálně unikátní index by to sice neumožnil, ale
    #    i tak tu musíme hlídat vlastníka – viz test s cizím klíčem).
    existujici = db.execute(
        select(Objednavka).where(
            Objednavka.idempotency_klic == payload.idempotency_klic,
            Objednavka.zakaznik_id == user.zakaznik_id,
        )
    ).scalar_one_or_none()
    if existujici is not None:
        response.status_code = 200
        return _detail(db, existujici)

    # 2) košík
    kosik = _kosik_s_polozkami(db, user)
    if kosik is None:
        raise HTTPException(status_code=409, detail="Košík je prázdný – přidejte prosím zboží.")

    # 3) doprava z DB (historická cena se zmrazí do objednávky)
    doprava = db.get(ZpusobDopravy, payload.doprava_id)
    if doprava is None:
        raise HTTPException(status_code=404, detail="Zvolený způsob dopravy není v nabídce – vyberte prosím jiný.")

    if payload.platba_metoda == MetodaPlatby.dobirka and not doprava.dobirka:
        raise HTTPException(status_code=409, detail="Zvolený způsob dopravy neumožňuje platbu dobírkou.")

    # 4) zamknout řádky produktů (MySQL FOR UPDATE; SQLite zámek neumí)
    parfem_ids = [p.parfem_id for p in kosik.polozky]
    lock_stmt = select(Parfem).where(Parfem.parfem_id.in_(parfem_ids))
    if db.bind and db.bind.dialect.name == "mysql":
        lock_stmt = lock_stmt.order_by(Parfem.parfem_id).with_for_update().execution_options(populate_existing=True)
    parfemy = {p.parfem_id: p for p in db.execute(lock_stmt).scalars()}

    # 5 + 6) ověření zásoby + výpočet cen Z DB (nikoli ze vstupu)
    polozky_vstupy = []
    celkem = _NULA
    for polozka in kosik.polozky:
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
        objednavka = Objednavka(
            zakaznik_id=user.zakaznik_id,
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

        # 8) položky s HISTORICKÝMI cenami (vysíláné množství + zmrazená cena)
        # 9) platba – pouze evidence zvolené metody, stav čekající, nikdy ne zaplaceno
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
                uzivatel_id=user.uzivatel_id,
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
            uzivatel_id=user.uzivatel_id,
            poznamka=_VYTVORENI,
        )
        db.add(prvni_stav)

        # 13) vyprázdnit košík (řádek košíku zůstává – prázdný košík)
        for polozka in list(kosik.polozky):
            db.delete(polozka)
        kosik.posledni_zmena = utc_now_naive()

        # 14) potvrzení transakce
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
        existujici = db.execute(
            select(Objednavka).where(
                Objednavka.idempotency_klic == payload.idempotency_klic,
                Objednavka.zakaznik_id == user.zakaznik_id,
            )
        ).scalar_one_or_none()
        if existujici is not None:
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
