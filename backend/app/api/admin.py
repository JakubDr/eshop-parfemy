"""
Admin API – kontrola objednávek a řízení jejich stavů.

 Stav mění POUZE administrátor (role v JWT + kontrola v kódu). Každá změna
se zapisuje do `historie_objednavky` (kdo/kdy/z čeho na co) a skladové
vrácení při stornu se píše do ledgeru `skladovy_pohyb`.

Povolené přechody stavů (terminal stavy dorucena/stornovana už ne):
    nova       → zaplacena | stornovana
    zaplacena  → odeslana   | stornovana
    odeslana   → dorucena
"""
from datetime import date, datetime, time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..outbox import zarad
from ..models import (
    HistorieObjednavky,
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
    Zakaznik,
    ZpusobDopravy,
)
from ..schemas import (
    AdminOrderDetail,
    AdminOrderOut,
    AdminZakaznikBrief,
    Page,
    StatusUpdateRequest,
)
from ..security import get_current_admin
from ..timeutil import utc_now_naive
from ._search import customer_search, like_pattern
from .orders import _detail, po_lhute

router = APIRouter(prefix="/admin", tags=["Administrace"])

POVOLENE_PRECHODY: dict[StavObjednavky, set[StavObjednavky]] = {
    StavObjednavky.nova: {StavObjednavky.zaplacena, StavObjednavky.stornovana},
    StavObjednavky.zaplacena: {StavObjednavky.odeslana, StavObjednavky.stornovana},
    StavObjednavky.odeslana: {StavObjednavky.dorucena},
    StavObjednavky.dorucena: set(),
    StavObjednavky.stornovana: set(),
}


SortOption = Literal[
    "id_desc",
    "id_asc",
    "cena_desc",
    "cena_asc",
    "vytvoreno_desc",
    "vytvoreno_asc",
]

# Řazení vždy s konečnou pojistkou podle id – jinak by MySQL při shodných
# hodnotách mohl stránkovat nestabilně.
_SORTS: dict[str, tuple] = {
    "id_desc": (Objednavka.objednavka_id.desc(),),
    "id_asc": (Objednavka.objednavka_id.asc(),),
    "cena_desc": (Objednavka.celkova_cena.desc(), Objednavka.objednavka_id.desc()),
    "cena_asc": (Objednavka.celkova_cena.asc(), Objednavka.objednavka_id.asc()),
    "vytvoreno_desc": (Objednavka.vytvoreno.desc(), Objednavka.objednavka_id.desc()),
    "vytvoreno_asc": (Objednavka.vytvoreno.asc(), Objednavka.objednavka_id.asc()),
}


def _filtry(
    stav: StavObjednavky | None,
    q: str | None,
    od: date | None,
    do: date | None,
) -> list:
    """Společné filtry pro počet i stránkovaný výpis. `q` hledá číslo
    objednávky (čistě numerický vstup) nebo jméno/příjmení/e-mail zákazníka.
    Data jsou filtrována na naivní UTC – stejné časování jako celý backend."""
    if do == date.max:
        raise HTTPException(status_code=400, detail="Zvolte dřívější koncové datum.")
    if od is not None and do is not None and od > do:
        raise HTTPException(status_code=400, detail="Počáteční datum je po koncovém.")
    filtry = []
    if stav is not None:
        filtry.append(Objednavka.stav == stav)
    if od is not None:
        filtry.append(Objednavka.vytvoreno >= datetime.combine(od, time.min))
    if do is not None:
        filtry.append(Objednavka.vytvoreno < datetime.combine(do + timedelta(days=1), time.min))
    if q:
        term = q.strip()
        podm = [
            func.lower(Zakaznik.jmeno).like(like_pattern(term), escape="\\"),
            func.lower(Zakaznik.prijmeni).like(like_pattern(term), escape="\\"),
            func.lower(Objednavka.nakup["kontakt"]["email"].as_string()).like(like_pattern(term), escape="\\"),
            func.lower(Zakaznik.email).like(like_pattern(term), escape="\\"),
        ]
        if term.isdecimal() and len(term) <= 19:
            podm.insert(0, Objednavka.objednavka_id == int(term))
        filtry.append(or_(*podm))
    return filtry


@router.get("/orders", response_model=Page[AdminOrderOut])
def list_orders(
    stav: StavObjednavky | None = Query(None, description="Filtr podle stavu"),
    q: str | None = Depends(customer_search),
    od: date | None = Query(None, description="Vytvořeno od (včetně dne, YYYY-MM-DD)"),
    do_: date | None = Query(None, alias="do", description="Vytvořeno do (včetně dne, YYYY-MM-DD)"),
    sort: SortOption = Query("id_desc", description="Způsob řazení"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> Page[AdminOrderOut]:
    """Paginovaný přehled všech objednávek + jméno zákazníka a dopravce.
    Nově i fulltextové hledání, datumové okno a volba řazení."""
    filtry = _filtry(stav, q, od, do_)

    pocet = select(func.count()).select_from(Objednavka)
    if q:
        pocet = pocet.join(Zakaznik, Objednavka.zakaznik_id == Zakaznik.zakaznik_id)
    total = db.scalar(pocet.where(*filtry))

    radky = db.execute(
        select(
            Objednavka.objednavka_id,
            Objednavka.vytvoreno,
            Objednavka.stav,
            Objednavka.celkova_cena,
            func.coalesce(func.sum(PolozkaObjednavky.pocet), 0).label("pocet_kusu"),
            Zakaznik.jmeno,
            Zakaznik.prijmeni,
            Zakaznik.email,
            Objednavka.nakup["pristup"].as_string().is_not(None).label("host"),
            Objednavka.nakup["kontakt"]["email"].as_string().label("kontakt_email"),
            ZpusobDopravy.nazev.label("doprava_nazev"),
        )
        .join(Zakaznik, Objednavka.zakaznik_id == Zakaznik.zakaznik_id)
        .join(ZpusobDopravy, Objednavka.doprava_id == ZpusobDopravy.doprava_id)
        .outerjoin(PolozkaObjednavky, Objednavka.objednavka_id == PolozkaObjednavky.objednavka_id)
        .where(*filtry)
        .group_by(
            Objednavka.objednavka_id,
            Objednavka.vytvoreno,
            Objednavka.stav,
            Objednavka.celkova_cena,
            Zakaznik.jmeno,
            Zakaznik.prijmeni,
            Zakaznik.email,
            ZpusobDopravy.nazev,
        )
        .order_by(*_SORTS[sort])
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    pages = max(1, -(-total // page_size))  # nastropové dělení
    items = [
        AdminOrderOut(
            objednavka_id=r._mapping["objednavka_id"],
            vytvoreno=r._mapping["vytvoreno"].isoformat(),
            stav=r._mapping["stav"],
            celkova_cena=float(r._mapping["celkova_cena"]),
            pocet_polozek=int(r._mapping["pocet_kusu"]),
            zakaznik_jmeno=r._mapping["jmeno"],
            zakaznik_prijmeni=r._mapping["prijmeni"],
            host=bool(r._mapping["host"]),
            zakaznik_email=r._mapping["kontakt_email"] or r._mapping["email"],
            doprava_nazev=r._mapping["doprava_nazev"],
        )
        for r in radky
    ]
    return Page[AdminOrderOut](items=items, total=total, page=page, page_size=page_size, pages=pages)


@router.get("/orders/{objednavka_id}", response_model=AdminOrderDetail)
def admin_order_detail(
    objednavka_id: int,
    _: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminOrderDetail:
    """Detail libovolné objednávky pro administrátora (včetně historie
    stavů a údajů o zákazníkovi – ty zákaznické API nikdy nevrací)."""
    objednavka = db.get(Objednavka, objednavka_id)
    if objednavka is None:
        raise HTTPException(status_code=404, detail="Objednávka nebyla nalezena.")
    zakaznik = db.get(Zakaznik, objednavka.zakaznik_id)
    brief = (
        AdminZakaznikBrief(
            zakaznik_id=zakaznik.zakaznik_id,
            jmeno=zakaznik.jmeno,
            prijmeni=zakaznik.prijmeni,
            email=zakaznik.email,
            telefon=zakaznik.telefon,
            aktivni=bool(zakaznik.aktivni),
        )
        if zakaznik is not None
        else None
    )
    detail = _detail(db, objednavka)
    return AdminOrderDetail(**detail.model_dump(), zakaznik=brief)


@router.patch("/orders/{objednavka_id}/status", response_model=AdminOrderDetail)
def update_status(
    objednavka_id: int,
    payload: StatusUpdateRequest,
    admin: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminOrderDetail:
    """Změna stavu objednávky + auditní záznam. Při stornu vrátí zboží na sklad.

    Transakčně: stav + historie + (návrat zásob + úprava platby) najedno,
    při chybě rollback celé změny.
    """
    return zmen_stav(db, objednavka_id, payload, admin)


def zmen_stav(db: Session, objednavka_id: int, payload: StatusUpdateRequest,
              admin: Uzivatel | None) -> AdminOrderDetail:
    # Zámek řádku (SELECT … FOR UPDATE): dva současné PATCH na tutéž objednávku
    # se musejí seřadit. Bez zámku by oba přečetli např. stav „nova“, oba
    # prošli kontrolou přechodu a storno by DVAKRÁT vrátilo zboží na sklad.
    # SQLite zámek ignoruje – proto je race krytý až MySQL integračním testem.
    objednavka = db.execute(
        select(Objednavka)
        .where(Objednavka.objednavka_id == objednavka_id)
        .with_for_update().execution_options(populate_existing=True)
    ).scalar_one_or_none()
    if objednavka is None:
        raise HTTPException(status_code=404, detail="Objednávka nebyla nalezena.")

    od = objednavka.stav
    kam = payload.stav
    if kam == StavObjednavky.zaplacena and po_lhute(objednavka):
        raise HTTPException(409, "Lhůta pro platbu vypršela. Objednávku stornujte.")
    if kam == StavObjednavky.zaplacena and (objednavka.nakup or {}).get("simulace"):
        raise HTTPException(409, "Demonstrační platbu může dokončit pouze zákazník v simulátoru.")
    if kam not in POVOLENE_PRECHODY[od]:
        raise HTTPException(
            status_code=409,
            detail="Tuto změnu stavu již nelze provést. Obnovte prosím detail objednávky.",
        )

    # Běžné čtení v REPEATABLE READ by mohlo vidět stav platby před
    # souběžným zaplacením, přestože objednávka je již zamčená.
    platba = db.scalar(select(Platba).where(Platba.objednavka_id == objednavka_id)
                       .with_for_update().execution_options(populate_existing=True))
    if admin is None and (kam != StavObjednavky.stornovana or od != StavObjednavky.nova
                          or not po_lhute(objednavka) or not platba
                          or platba.metoda not in (MetodaPlatby.platebni_karta, MetodaPlatby.bankovni_prevod)
                          or platba.stav not in (StavPlatby.cekajici, StavPlatby.odmitnuta)):
        raise HTTPException(409, "Objednávka již nepodléhá automatickému stornu.")
    now = utc_now_naive()
    try:
        # zboží zpět na sklad při stornu (pouze pokud ještě nebylo odesláno –
        # dorucena/stornovana z odeslané už zakazujeme výše pouze částečně:
        # odeslana → stornovana zakázána, takže sem se stornem dostanou jen
        # nova/zaplacena, tedy zboží ještě fyzicky nevyjelo)
        if kam == StavObjednavky.stornovana:
            for polozka in db.execute(
                select(PolozkaObjednavky)
                .where(PolozkaObjednavky.objednavka_id == objednavka.objednavka_id)
                .order_by(PolozkaObjednavky.parfem_id)
                .with_for_update()
            ).scalars():
                parfem = db.get(Parfem, polozka.parfem_id, with_for_update=True)
                if parfem is None:  # mezitím smazaný produkt – přeskoč a pokračuj v rollbacku níže
                    raise HTTPException(
                        status_code=409,
                        detail=f"Produkt {polozka.parfem_id} mezitím zmizel – storno nelze dokončit.",
                    )
                if parfem.skladem + polozka.pocet > 65_535:
                    raise HTTPException(status_code=409, detail=f"Po vrácení by zásoba produktu #{parfem.parfem_id} překročila 65 535 ks.")
                parfem.skladem += polozka.pocet
                pohyb = SkladovyPohyb(
                    parfem_id=parfem.parfem_id,
                    objednavka_id=objednavka.objednavka_id,
                    typ=TypPohybu.vraceni,
                    zmena=polozka.pocet,
                    stav_po=parfem.skladem,
                    uzivatel_id=admin.uzivatel_id if admin else None,
                    poznamka=f"storno objednávky #{objednavka.objednavka_id}",
                )
                db.add(pohyb)

            # platba nikdy nebyla reálně provedena → po stornu končí jako
            # odmitnuta (čekající) nebo vracena (pokud už byla adminem označena
            # za zaplacenou a peníze by se vrací mimo systém)
            if platba is not None:
                if platba.stav == StavPlatby.zaplacena:
                    platba.stav = StavPlatby.vracena
                elif platba.stav == StavPlatby.cekajici:
                    platba.stav = StavPlatby.odmitnuta

        # platba označená za zaplacenou JEN na explicitní pokyn administrátora
        # (při přechodu nova → zaplacena) – nikdy automaticky
        if kam == StavObjednavky.zaplacena and platba is not None:
            if platba.stav == StavPlatby.cekajici:
                platba.stav = StavPlatby.zaplacena
                platba.datum_platby = now

        objednavka.stav = kam
        audit = HistorieObjednavky(
            objednavka_id=objednavka.objednavka_id,
            stav_od=od,
            stav_do=kam,
            uzivatel_id=admin.uzivatel_id if admin else None,
            poznamka=payload.poznamka,
        )
        db.add(audit)
        if kam == StavObjednavky.odeslana:
            zarad(db, "odeslani-objednavky", objednavka=objednavka_id)
        elif kam == StavObjednavky.stornovana:
            zarad(db, "storno-objednavky", objednavka=objednavka_id)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise

    db.refresh(objednavka)
    return admin_order_detail(objednavka_id, admin, db)
