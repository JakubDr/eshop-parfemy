"""
Souběžná změna stavu objednávky nad SKUTEČNOU MySQL – regresní test P0.

Scénář: dva administrátoři kliknou na „storno“ téže objednávky ve stejný
okamžik. Bez zámku řádku (`SELECT … FOR UPDATE` v app/api/admin.py) by oba
přečetli stav „nova“, oba prošli kontrolou přechodu a zboží by se VRÁTILO NA
SKLAD DVAKRÁT (dvě položky ledgeru, zásoba +2násobek).

Test běží jen s markerem `integration` a nastavenou TEST_MYSQL_URL; vytváří
si VLASTNÍ dočasnou databanci (nikdy nesahá do eshop_parfemy) a po sobě
uklidí jen po sobě. SQLite tento test nedokáže nahradit – zámek
SQLite ignoruje.
"""
import os
import threading
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker
from fastapi import HTTPException

from app.api.admin import update_status
from app.models import (
    Base,
    Dopravce,
    HistorieObjednavky,
    Kategorie,
    Koncentrace,
    Objednavka,
    Parfem,
    Platba,
    PolozkaObjednavky,
    SkladovyPohyb,
    StavObjednavky,
    StavPlatby,
    TypPohybu,
    Uzivatel,
    UzivatelRole,
    Urceni,
    Zakaznik,
    ZpusobDopravy,
    Znacka,
)
from app.schemas import StatusUpdateRequest

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(
        os.environ.get("TEST_MYSQL_URL") is None,
        reason="vyžaduje MySQL – nastav TEST_MYSQL_URL",
    ),
]

DOCASENA = "qa_conc_" + uuid4().hex
POCET_KUSU = 3  # kusy v objednávce – po stornu se musí vrátit PRÁVĚ jednou
POCATECNI_SKLADEM = 10


@pytest.fixture()
def conc_session():
    """Vytvoří vlastní dočasnou DB, nasadí schéma, nasadí syntetická data.

    Data jsou výhradně syntetická (žádné reálné účty ani objednávky).
    """
    url = make_url(os.environ["TEST_MYSQL_URL"])
    srv = create_engine(url.set(database=None), isolation_level="AUTOCOMMIT")
    with srv.connect() as conn:
        conn.exec_driver_sql(
            f"CREATE DATABASE `{DOCASENA}` CHARACTER SET utf8mb4 "
            "COLLATE utf8mb4_0900_ai_ci"
        )
    eng = create_engine(url.set(database=DOCASENA), pool_pre_ping=True)
    Base.metadata.create_all(eng)

    Session = sessionmaker(bind=eng, expire_on_commit=False)
    seed = Session()
    seed.add_all(
        [
            Dopravce(dopravce_id=1, nazev="Česká pošta syntetická", aktivni=1),
            Znacka(znacka_id=1, nazev="Testovací značka", zeme_puvodu="CZ"),
            Kategorie(kategorie_id=1, nazev="Syntetická kategorie", urceni=Urceni.unisex, aktivni=1),
            ZpusobDopravy(
                doprava_id=1,
                dopravce_id=1,
                nazev="Syntetická doprava",
                cena=109,
                odhad_dni=2,
                sledovani=0,
                dobirka=0,
            ),
            Parfem(
                parfem_id=1,
                znacka_id=1,
                kategorie_id=1,
                nazev="Syntetický parfém",
                koncentrace=Koncentrace.EDT,
                objem_ml=100,
                cena=1000,
                skladem=POCATECNI_SKLADEM,
            ),
            Zakaznik(zakaznik_id=1, jmeno="Syntetický", prijmeni="Zákazník", email="syn1@example.invalid"),
            Uzivatel(
                uzivatel_id=1,
                zakaznik_id=1,
                email="syn1@example.invalid",
                heslo_hash="$argon2id$synthetic-fixture-not-a-real-hash",
                role=UzivatelRole.admin,
                aktivni=1,
            ),
            Objednavka(
                objednavka_id=1,
                zakaznik_id=1,
                doprava_id=1,
                stav=StavObjednavky.nova,
                celkova_cena=3000 + 109,
                cena_dopravy=109,
                dorucovaci_ulice="Syntetická 1",
                dorucovaci_mesto="Syntetické Město",
                dorucovaci_psc="11111",
                dorucovaci_zeme="CZ",
            ),
            PolozkaObjednavky(
                polozka_id=1,
                objednavka_id=1,
                parfem_id=1,
                pocet=POCET_KUSU,
                cena_za_kus=1000,
                sleva_procent=0,
            ),
            Platba(platba_id=1, objednavka_id=1, metoda="platebni_karta", castka=3109, stav=StavPlatby.cekajici),
        ]
    )
    seed.commit()
    admin_ucet = seed.get(Uzivatel, 1)
    try:
        yield Session, admin_ucet
    finally:
        seed.close()
        eng.dispose()
        srv.dispose()
        srv2 = create_engine(url.set(database=None), isolation_level="AUTOCOMMIT")
        with srv2.connect() as conn:
            conn.exec_driver_sql(f"DROP DATABASE `{DOCASENA}`")
        srv2.dispose()


def test_dva_soubtezni_storna_vrati_zasobu_prave_jednou(conc_session):
    Session, admin_ucet = conc_session
    vysledky: list[str] = []
    zamek = threading.Lock()
    preparej = threading.Barrier(2)

    def pokus():
        sess = Session()
        try:
            preparej.wait(10)  # obě vlákna odstartují současně
            update_status(
                1,
                StatusUpdateRequest(stav=StavObjednavky.stornovana, poznamka="souběžné storno"),
                admin_ucet,
                sess,
            )
            with zamek:
                vysledky.append("ok")
        except HTTPException as exc:
            with zamek:
                vysledky.append(f"http-{exc.status_code}")
        except Exception as exc:  # noqa: BLE001 – popisujeme do assertu
            with zamek:
                vysledky.append(f"chyba-{type(exc).__name__}: {exc}")
        finally:
            sess.close()

    vlakna = [threading.Thread(target=pokus) for _ in range(2)]
    for t in vlakna:
        t.start()
    for t in vlakna:
        t.join(30)

    # Právě jeden PATCH uspěje, druhý musí dostat 409 (už stornováno).
    assert sorted(vysledky) == ["http-409", "ok"], f"neočekávaný průběh: {vysledky}"

    overovaci = Session()
    try:
        objednavka = overovaci.get(Objednavka, 1)
        assert objednavka.stav == StavObjednavky.stornovana

        # Ledger: jediná položka „vraceni“ – žádné dvojité vrácení zásob.
        Pocet_vraceni = overovaci.execute(
            select(func.count())
            .select_from(SkladovyPohyb)
            .where(SkladovyPohyb.objednavka_id == 1, SkladovyPohyb.typ == TypPohybu.vraceni)
        ).scalar_one()
        assert Pocet_vraceni == 1, f"dvojité vrácení – {Pocet_vraceni} záznamů v ledgeru"

        # Sklad se zvýšil PRÁVĚ o kusy z objednávky (ne dvojnásobek).
        parfem = overovaci.get(Parfem, 1)
        assert parfem.skladem == POCATECNI_SKLADEM + POCET_KUSU, (
            f"zásoba {parfem.skladem} – očekáváno {POCATECNI_SKLADEM + POCET_KUSU}"
        )

        # Audit: jediná historie „→ stornovana“ (prohrané vlákno nic nezapsalo).
        Pocet_historie = overovaci.execute(
            select(func.count())
            .select_from(HistorieObjednavky)
            .where(HistorieObjednavky.objednavka_id == 1, HistorieObjednavky.stav_do == StavObjednavky.stornovana)
        ).scalar_one()
        assert Pocet_historie == 1, f"dvojité zápis do historie – {Pocet_historie} řádků"

        # Platba po stornu končí „odmitnuta“ (byla čekající) – jedněm přesunem.
        platba = overovaci.execute(select(Platba).where(Platba.objednavka_id == 1)).scalar_one()
        assert platba.stav == StavPlatby.odmitnuta
    finally:
        overovaci.close()


def test_storno_po_soubeznem_prijmu_a_zaplaceni(conc_session):
    """První čtení uživatele vytvoří v MySQL starší snímek transakce."""
    from app.api.admin_products import adjust_stock
    from app.schemas import AdminStockAdjustRequest

    Session, admin = conc_session
    with Session() as stale, Session() as other:
        actor = stale.get(Uzivatel, 1)
        adjust_stock(1, AdminStockAdjustRequest(zmena=5, dovod="Dodávka"), admin, other)
        update_status(1, StatusUpdateRequest(stav=StavObjednavky.zaplacena), admin, other)
        update_status(1, StatusUpdateRequest(stav=StavObjednavky.stornovana), actor, stale)
    with Session() as check:
        assert check.get(Parfem, 1).skladem == POCATECNI_SKLADEM + 5 + POCET_KUSU
        assert check.get(Platba, 1).stav == StavPlatby.vracena


def test_vzajemna_deaktivace_spravcu(conc_session):
    from app.api.admin_customers import deactivate_customer

    Session, admin = conc_session
    with Session() as first, Session() as second:
        first.add(Zakaznik(zakaznik_id=2, jmeno="Druhý", prijmeni="Správce", email="syn2@example.invalid"))
        first.flush()
        first.add(Uzivatel(uzivatel_id=2, zakaznik_id=2, role=UzivatelRole.admin,
                           email="syn2@example.invalid", heslo_hash=admin.heslo_hash, aktivni=1))
        first.commit()
        actor = second.get(Uzivatel, 2)
        deactivate_customer(2, admin, first)
        with pytest.raises(HTTPException) as exc:
            deactivate_customer(1, actor, second)
        assert exc.value.status_code == 403
    with Session() as check:
        assert check.get(Uzivatel, 1).aktivni == 1
        assert check.get(Uzivatel, 2).aktivni == 0
