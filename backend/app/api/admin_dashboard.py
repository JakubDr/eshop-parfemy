"""
Přehled administrace (fáze 7).

Všechna čísla počítá databáze agregací – API nesesbírá tabulky do paměti.
Rozlišujeme dvě čísla, která se snadno zaměňují:
- `hodnota_nestornovanych` – slibovaná hodnota objednávek (bez storní),
- `trzby_zaplacene` – pouze platby skutečně označené za zaplacené.
Nezaplacené objednávky tedy NIKDY nepředstíráme jako přijaté peníze.
"""
from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from .admin_customers import skutecny_profil
from ..db import get_db
from ..models import (
    Objednavka,
    Parfem,
    Platba,
    PolozkaObjednavky,
    StavObjednavky,
    StavPlatby,
    Uzivatel,
    Zakaznik,
    Znacka,
    ZpusobDopravy,
)
from ..schemas import (
    NIZKA_ZASOBA,
    AdminDashboardOut,
    AdminDenniBod,
    AdminOrderOut,
    AdminStavRozdeneleni,
    AdminTopProdukt,
)
from ..security import get_current_admin
from ..timeutil import utc_now_naive

router = APIRouter(prefix="/admin", tags=["Administrace – přehled"])

MAX_RADKU = 92  # horní strop denní řady (včetně) – delší období odmítneme
VYCHOZI_DNY = 29  # výchozí okno je posledních 30 dní


def _range(od: date | None, do: date | None) -> tuple[date, date]:
    """Normalizace období. Implicitní je posledních 30 dní (UTC)."""
    do_dat = do or utc_now_naive().date()
    if do_dat == date.max or do_dat.year < 1000 or (od and od.year < 1000):
        raise HTTPException(status_code=400, detail="Zvolte platné období.")
    od_dat = od or (do_dat - timedelta(days=VYCHOZI_DNY))
    if od_dat > do_dat:
        raise HTTPException(status_code=400, detail="Počáteční datum je po koncovém.")
    if (do_dat - od_dat).days >= MAX_RADKU:
        raise HTTPException(
            status_code=400,
            detail=f"Rozsah delší než {MAX_RADKU} dní – zvolte kratší období.",
        )
    return od_dat, do_dat


def _meze(od_dat: date, do_dat: date) -> tuple[datetime, datetime]:
    """[od 00:00, do+1 00:00) – polotevřené okno podle naivního UTC."""
    return (
        datetime.combine(od_dat, time.min),
        datetime.combine(do_dat + timedelta(days=1), time.min),
    )


def _poslednich_5_objednavek(db: Session) -> list[AdminOrderOut]:
    """Posledních 5 objednávek včetně zákazníka a dopravce – stejný tvar
    jako administrátorský seznam, ať UI nepotřebuje dva různé modely."""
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
        .outerjoin(
            PolozkaObjednavky,
            Objednavka.objednavka_id == PolozkaObjednavky.objednavka_id,
        )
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
        .order_by(Objednavka.objednavka_id.desc())
        .limit(5)
    ).all()
    return [
        AdminOrderOut(
            objednavka_id=r._mapping["objednavka_id"],
            vytvoreno=r._mapping["vytvoreno"].isoformat(),
            stav=r._mapping["stav"],  # type: ignore[arg-type]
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


@router.get("/prehled", response_model=AdminDashboardOut)
def dashboard(
    od: date | None = Query(None, description="Počáteční datum období (YYYY-MM-DD, implicitně před 30 dny)"),
    do_: date | None = Query(None, alias="do", description="Koncové datum období (YYYY-MM-DD, implicitně dnes)"),
    _: Uzivatel = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminDashboardOut:
    """Souhrn administrace – karty, rozdělení stavů, žebříček prodeje,
    poslední objednávky a denní řada. Vše agregováno SQL."""
    od_dat, do_dat = _range(od, do_)
    mez_od, mez_do = _meze(od_dat, do_dat)
    nestornovana = Objednavka.stav != StavObjednavky.stornovana

    zaku = db.execute(
        select(func.count(), func.sum(case((Zakaznik.aktivni == 1, 1), else_=0))).select_from(Zakaznik).where(skutecny_profil())
    ).one()
    objed = db.execute(
        select(
            func.count(),
            func.sum(case((Objednavka.stav == StavObjednavky.nova, 1), else_=0)),
            func.coalesce(
                func.sum(case((nestornovana, Objednavka.celkova_cena), else_=0)), 0.0
            ),
        ).select_from(Objednavka)
    ).one()
    prod = db.execute(
        select(
            func.count(),
            func.sum(
                case(
                    ((Parfem.skladem > 0) & (Parfem.skladem <= NIZKA_ZASOBA), 1),
                    else_=0,
                )
            ),
            func.sum(case((Parfem.skladem == 0, 1), else_=0)),
        ).select_from(Parfem)
    ).one()
    # Datum přijetí platby se může lišit od data vzniku objednávky.
    zaplaceno = (
        select(func.date(Platba.datum_platby).label("den"), func.sum(Platba.castka))
        .join(Objednavka, Objednavka.objednavka_id == Platba.objednavka_id)
        .where(Platba.stav == StavPlatby.zaplacena, nestornovana)
    )
    trzby = db.scalar(
        select(func.sum(Platba.castka))
        .join(Objednavka, Objednavka.objednavka_id == Platba.objednavka_id)
        .where(Platba.stav == StavPlatby.zaplacena, nestornovana)
    ) or 0
    platby = {str(den): castka for den, castka in db.execute(
        zaplaceno.where(Platba.datum_platby >= mez_od, Platba.datum_platby < mez_do)
        .group_by(func.date(Platba.datum_platby))
    )}
    rozdel = [
        AdminStavRozdeneleni(
            stav=r._mapping["stav"],  # type: ignore[arg-type]
            pocet=int(r._mapping["p"]),
            hodnota=float(r._mapping["h"]),
        )
        for r in db.execute(
            select(
                Objednavka.stav,
                func.count().label("p"),
                func.coalesce(func.sum(Objednavka.celkova_cena), 0.0).label("h"),
            )
            .group_by(Objednavka.stav)
            .order_by(Objednavka.stav)
        ).all()
    ]

    top = [
        AdminTopProdukt(
            parfem_id=r._mapping["parfem_id"],
            nazev=r._mapping["nazev"],
            znacka_nazev=r._mapping["znacka_nazev"],
            kusy_prodej=int(r._mapping["kusy"]),
        )
        for r in db.execute(
            select(
                Parfem.parfem_id,
                Parfem.nazev,
                Znacka.nazev.label("znacka_nazev"),
                func.coalesce(func.sum(PolozkaObjednavky.pocet), 0).label("kusy"),
            )
            .join(PolozkaObjednavky, PolozkaObjednavky.parfem_id == Parfem.parfem_id)
            .join(Objednavka, PolozkaObjednavky.objednavka_id == Objednavka.objednavka_id)
            .join(Znacka, Parfem.znacka_id == Znacka.znacka_id)
            .where(nestornovana)
            .group_by(Parfem.parfem_id, Parfem.nazev, Znacka.nazev)
            .order_by(func.coalesce(func.sum(PolozkaObjednavky.pocet), 0).desc(), Parfem.parfem_id.asc())
            .limit(5)
        ).all()
    ]

    rada_rows = db.execute(
        select(
            func.date(Objednavka.vytvoreno).label("den"),
            func.count().label("p"),
            func.coalesce(func.sum(Objednavka.celkova_cena), 0.0).label("h"),
        )
        .where(
            nestornovana,
            Objednavka.vytvoreno >= mez_od,
            Objednavka.vytvoreno < mez_do,
        )
        .group_by(func.date(Objednavka.vytvoreno))
    ).all()
    po_dnech = {str(r._mapping["den"])[:10]: r for r in rada_rows}

    denni: list[AdminDenniBod] = []
    den = od_dat
    while den <= do_dat:
        r = po_dnech.get(den.isoformat())
        denni.append(
            AdminDenniBod(
                den=den.isoformat(),
                trzby=float(platby.get(den.isoformat(), 0)),
                objednavek=int(r._mapping["p"]) if r else 0,
                hodnota=float(r._mapping["h"]) if r else 0.0,
            )
        )
        den += timedelta(days=1)

    return AdminDashboardOut(
        zakazniku_celkem=int(zaku[0]),
        zakazniku_aktivnich=int(zaku[1] or 0),
        objednavek_celkem=int(objed[0]),
        objednavek_nova=int(objed[1] or 0),
        objednavek_v_obdobi=sum(b.objednavek for b in denni),
        produktu_celkem=int(prod[0]),
        produktu_nizka_zasoba=int(prod[1] or 0),
        produktu_vyprodanych=int(prod[2] or 0),
        hodnota_nestornovanych=float(objed[2]),
        trzby_zaplacene=float(trzby),
        trzby_v_obdobi=float(sum(platby.values())),
        posledni_objednavky=_poslednich_5_objednavek(db),
        rozdeleni_stavu=rozdel,
        top_prodej=top,
        denni_rada=denni,
        obdobi_od=od_dat.isoformat(),
        obdobi_do=do_dat.isoformat(),
    )
