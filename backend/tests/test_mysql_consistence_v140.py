"""
DB konzistence V1.4.0 (fáze 8C) nad SKUTEČNOU MySQL – chybějící scénáře.

Oproti test_mysql_concurrency.py (souběžné storno) tento modul pokrývá:

1. Souběžné odeslání téže objednávky (idempotency klíč) – právě jedna objednávka.
2. Poslední kus – dva zákazníci současně kupují poslední kus; právě jeden uspěje.
3. Historická cena – položky objednávky zmrazují cenu, změna ceny v katalogu
   existující objednávku nesmí přesáhnout; košík naopak cenu sleduje živě.
4. Evidence dopravy – objednávka má snapshot ceny dopravy; nová objednávka
   užít cenu novou.
5. Soulad skladu a ledgeru – skladem = počáteční stav + součet podepsaných
   pohybů; souhrn stav_po na každém řádku ledgeru sedí.
6. Sekvenční dvojité storno – druhé storno musí dostat 409 a zásoba se vrátí
   jen jednou.

Test běží jen s markerem `integration` + TEST_MYSQL_URL. Vytváří si vlastní
dočasnou databanci `qa_v140_kc_<hex>` (nikdy nesahá do eshop_parfemy ani do
qa_v140*). Guard: TEST_MYSQL_URL musí mířit na databanci qa_v140*.
"""
import os
import threading
import uuid
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker
from fastapi import HTTPException
from fastapi.responses import Response

from app.api.admin import update_status
from app.api.admin_products import adjust_stock
from app.api.cart import pridej_polozku
from app.api.orders import checkout
from app.models import (
    Base,
    Dopravce,
    HistorieObjednavky,
    Kategorie,
    Koncentrace,
    Kosik,
    MetodaPlatby,
    Objednavka,
    Parfem,
    Platba,
    PolozkaKosiku,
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
from app.schemas import (
    AdminStockAdjustRequest,
    CartItemAddRequest,
    OrderCreateRequest,
    StatusUpdateRequest,
)

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(
        os.environ.get("TEST_MYSQL_URL") is None,
        reason="vyžaduje MySQL – nastav TEST_MYSQL_URL",
    ),
]

DOCASENA = "qa_v140_kc_" + uuid4().hex
POCATECNI_ZASOBY = {1: 1, 2: 5, 3: 10}  # parfem_id -> počáteční zásoba


@pytest.fixture()
def kc_session():
    """Vlastní dočasná DB s Guardem – syntetická data, nic reálného."""
    url = make_url(os.environ["TEST_MYSQL_URL"])
    if (url.host != "127.0.0.1" or url.port != 13306 or url.query
            or not (url.database or "").startswith("qa_v140_")):
        pytest.fail(
            "TEST_MYSQL_URL musí mířit na izolovanou QA databanci qa_v140* – "
            "jiné cíle test nesmí zasáhnout."
        )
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
            Dopravce(dopravce_id=1, nazev="Syntetický dopravce", aktivni=1),
            Znacka(znacka_id=1, nazev="Syntetická značka", zeme_puvodu="CZ"),
            Kategorie(kategorie_id=1, nazev="Syntetická kategorie", urceni=Urceni.unisex, aktivni=1),
            ZpusobDopravy(doprava_id=1, dopravce_id=1, nazev="Syntetická doprava s dobírkou",
                          cena=109, odhad_dni=2, sledovani=0, dobirka=1),
            ZpusobDopravy(doprava_id=2, dopravce_id=1, nazev="Syntetická balíkovna",
                          cena=69, odhad_dni=3, sledovani=1, dobirka=0),
            Parfem(parfem_id=1, znacka_id=1, kategorie_id=1, nazev="Syntetický poslední kus",
                   koncentrace=Koncentrace.EDT, objem_ml=50, cena=1000, skladem=POCATECNI_ZASOBY[1]),
            Parfem(parfem_id=2, znacka_id=1, kategorie_id=1, nazev="Syntetický standard",
                   koncentrace=Koncentrace.EDP, objem_ml=100, cena=2000, skladem=POCATECNI_ZASOBY[2]),
            Parfem(parfem_id=3, znacka_id=1, kategorie_id=1, nazev="Syntetický hojný",
                   koncentrace=Koncentrace.EDT, objem_ml=30, cena=500, skladem=POCATECNI_ZASOBY[3]),
        ]
    )
    for sid, jmeno, prijmeni, role in [
        (1, "První", "Syntetický", UzivatelRole.zakaznik),
        (2, "Druhý", "Syntetický", UzivatelRole.zakaznik),
        (3, "Třetí", "Syntetický", UzivatelRole.zakaznik),
        (4, "Správce", "Syntetický", UzivatelRole.admin),
    ]:
        email = f"syn{sid}@qa.example.com"
        seed.add(Zakaznik(zakaznik_id=sid, jmeno=jmeno, prijmeni=prijmeni, email=email))
        seed.add(Uzivatel(uzivatel_id=sid, zakaznik_id=sid, email=email,
                          heslo_hash="$argon2id$synthetic-fixture-not-a-real-hash",
                          role=role, aktivni=1))
    seed.commit()
    try:
        yield Session
    finally:
        seed.close()
        eng.dispose()
        srv.dispose()
        srv2 = create_engine(url.set(database=None), isolation_level="AUTOCOMMIT")
        with srv2.connect() as conn:
            conn.exec_driver_sql(f"DROP DATABASE `{DOCASENA}`")
        srv2.dispose()


# ---------- pomocníci ----------

def _pridej_do_kosiku(Session, uzivatel_id: int, parfem_id: int, pocet: int) -> None:
    s = Session()
    try:
        user = s.get(Uzivatel, uzivatel_id)
        pridej_polozku(CartItemAddRequest(parfem_id=parfem_id, pocet=pocet), user, s)
        s.commit()
    finally:
        s.close()


def _payload(doprava_id: int = 1, klic: str | None = None) -> OrderCreateRequest:
    return OrderCreateRequest(
        dorucovaci_ulice="Syntetická 1",
        dorucovaci_mesto="Syntetice",
        dorucovaci_zeme="CZ",
        dorucovaci_psc="12345",
        doprava_id=doprava_id,
        platba_metoda=MetodaPlatby.platebni_karta,
        idempotency_klic=klic or str(uuid.uuid4()),
    )


def _checkout(Session, uzivatel_id: int, payload: OrderCreateRequest):
    """Provede checkout v vlastní session; vrátí (status, objednavka_id) nebo chybový kód."""
    s = Session()
    try:
        resp = Response()
        detail = checkout(payload, resp, s.get(Uzivatel, uzivatel_id), s)
        return resp.status_code, detail.objednavka_id
    except HTTPException as exc:
        return exc.status_code, None
    except Exception as exc:  # noqa: BLE001 – popsat do assertu
        return f"chyba-{type(exc).__name__}: {exc}", None
    finally:
        s.close()


def _spousej(Session, uzivatelesti: list[int], payload: OrderCreateRequest, opakuji_se_klice: bool = False):
    """Spusť checkouty paralelně přes bariéru; vrátí seznam (status, id)."""
    results: list = []
    zamek = threading.Lock()
    bariéra = threading.Barrier(len(uzivatelesti))

    def pokus(uid: int):
        s = Session()
        try:
            bariéra.wait(10)
            resp = Response()
            detail = checkout(payload if opakuji_se_klice else _payload(), resp, s.get(Uzivatel, uid), s)
            with zamek:
                results.append((resp.status_code, detail.objednavka_id))
        except HTTPException as exc:
            with zamek:
                results.append((exc.status_code, None))
        except Exception as exc:  # noqa: BLE001
            with zamek:
                results.append((f"chyba-{type(exc).__name__}: {exc}", None))
        finally:
            s.close()

    vlakna = [threading.Thread(target=pokus, args=(uid,)) for uid in uzivatelesti]
    for t in vlakna:
        t.start()
    for t in vlakna:
        t.join(30)
    return results


def _objednavky(Session) -> list[Objednavka]:
    s = Session()
    try:
        return list(s.scalars(select(Objednavka)).all())
    finally:
        s.close()


def _sklad(Session, parfem_id: int) -> int:
    s = Session()
    try:
        return s.get(Parfem, parfem_id).skladem
    finally:
        s.close()


# ---------- scénáře ----------

def test_soubtezne_odeslani_s_idempotenci_vytvori_prave_jednu_objednavku(kc_session):
    """Tentýž zákazník odešle dvakrát tentýž košík se stejným klíčem současně."""
    Session = kc_session
    _pridej_do_kosiku(Session, 1, 2, 2)
    klic = str(uuid.uuid4())
    vysledky = _spousej(Session, [1, 1], _payload(klic=klic), opakuji_se_klice=True)

    ids = [oid for (st, oid) in vysledky if oid is not None]
    assert len(ids) == 2, f"oba požadavky musí vrátit objednávku: {vysledky}"
    assert ids[0] == ids[1], "oba požadavky musí vrátit tutéž objednávku"
    assert all(isinstance(st, int) and st in (200, 201) for st, _ in vysledky), vysledky

    obj = _objednavky(Session)
    assert len(obj) == 1, f"počet objednávek: {len(obj)}"
    s = Session()
    try:
        platby = s.scalars(select(Platba).where(Platba.objednavka_id == obj[0].objednavka_id)).all()
        assert len(platby) == 1, "platba musí existovat právě jednou"
        pohyby = s.scalars(
            select(SkladovyPohyb).where(
                SkladovyPohyb.objednavka_id == obj[0].objednavka_id,
                SkladovyPohyb.typ == TypPohybu.prodej,
            )
        ).all()
        assert len(pohyby) == 1, f"prodej zapsán {len(pohyby)}× – dvojité stržení zásoby"
        kosik = s.scalar(select(Kosik).where(Kosik.uzivatel_id == 1))
        if kosik is not None:
            pocet = s.scalar(
                select(func.count()).select_from(PolozkaKosiku).where(PolozkaKosiku.kosik_id == kosik.kosik_id)
            )
            assert pocet == 0, "košík se musí vyprázdnit právě jednou"
    finally:
        s.close()
    assert _sklad(Session, 2) == POCATECNI_ZASOBY[2] - 2, "zásoba musí klesnout jen o 2 ks"


def test_posledni_kus_poda_pouze_jeden_zakaznik(kc_session):
    """Parfém má 1 ks; dva zákazníci s ním naplněnými košíky soutěží současně."""
    Session = kc_session
    _pridej_do_kosiku(Session, 2, 1, 1)
    _pridej_do_kosiku(Session, 3, 1, 1)
    vysledky = _spousej(Session, [2, 3], _payload())  # každý vlastní payload (různý klíč)

    uspesne = [oid for (st, oid) in vysledky if oid is not None]
    zamitnute = [st for (st, oid) in vysledky if oid is None]
    assert len(uspesne) == 1, f"právě jeden zákazník musí uspět: {vysledky}"
    assert zamitnute == [409], f"druhý musí dostat 409: {vysledky}"

    assert len(_objednavky(Session)) == 1, "vzniknout musí právě jedna objednávka"
    assert _sklad(Session, 1) == 0, "zásoba poslední kusu musí klesnout na 0, nikdy ne do ztracena"
    s = Session()
    try:
        prodej = s.scalars(
            select(SkladovyPohyb).where(
                SkladovyPohyb.parfem_id == 1, SkladovyPohyb.typ == TypPohybu.prodej
            )
        ).all()
        assert len(prodej) == 1, f"prodej poslední kusu zapsán {len(prodej)}×"
    finally:
        s.close()


def test_historicka_cena_objednavky_prezije_zvyseni_ceny_v_katalogu(kc_session):
    """Objednávka má zmrazenou cenu; katalogová změna sepromítí až do nového košíku."""
    Session = kc_session
    pred = _sklad(Session, 2)
    _pridej_do_kosiku(Session, 1, 2, 1)
    _, oid = _checkout(Session, 1, _payload())
    assert oid is not None

    s = Session()
    try:
        polozka = s.scalar(select(PolozkaObjednavky).where(PolozkaObjednavky.objednavka_id == oid))
        assert float(polozka.cena_za_kus) == 2000.0, "položka musí nést cenu ve výši při nákupu"
        obj = s.get(Objednavka, oid)
        assert float(obj.celkova_cena) == 2109.0, "celková cena objednávky se nesmí měnit zpětně"
        # změna katalogové ceny –/orders se nesmí dotknout
        parfem = s.get(Parfem, 2)
        parfem.cena = 3000
        s.commit()
    finally:
        s.close()

    s = Session()
    try:
        polozka = s.scalar(select(PolozkaObjednavky).where(PolozkaObjednavky.objednavka_id == oid))
        assert float(polozka.cena_za_kus) == 2000.0, "historická cena položky musí zůstat 2000"
        obj = s.get(Objednavka, oid)
        assert float(obj.celkova_cena) == 2109.0, "celková cena objednávky musí zůstat 2109"
    finally:
        s.close()

    # košík naopak sleduje katalog živě – nové pořízení už zaplatí 3000
    _pridej_do_kosiku(Session, 1, 2, 1)
    s = Session()
    try:
        kosik = s.scalar(select(Kosik).where(Kosik.uzivatel_id == 1))
        assert kosik is not None
        polozky = s.scalars(select(PolozkaKosiku).where(PolozkaKosiku.kosik_id == kosik.kosik_id)).all()
        assert len(polozky) == 1
        fresh = s.get(Parfem, 2)
        assert float(fresh.cena) == 3000.0, "katalogová cena po úpravě musí sedět"
    finally:
        s.close()
    assert _sklad(Session, 2) == pred - 1, "zásoba: −1 z první objednávky, druhý nákup zatím neodelán"


def test_evidence_dopravy_zustava_snapshot_objednavky(kc_session):
    """Změna ceny dopravy nesmí přepsat historii; nová objednávka užije novou cenu."""
    Session = kc_session
    _pridej_do_kosiku(Session, 1, 2, 1)
    _, oid1 = _checkout(Session, 1, _payload(doprava_id=1))
    assert oid1 is not None

    s = Session()
    try:
        doprava = s.get(ZpusobDopravy, 1)
        doprava.cena = 150
        s.commit()
    finally:
        s.close()

    s = Session()
    try:
        obj1 = s.get(Objednavka, oid1)
        assert float(obj1.cena_dopravy) == 109.0, "snapshot ceny dopravy v existující objednávce musí sedět"
        assert float(obj1.celkova_cena) == 2109.0, "celková cena staré objednávky se nesmí měnit"
    finally:
        s.close()

    _pridej_do_kosiku(Session, 1, 2, 1)
    _, oid2 = _checkout(Session, 1, _payload(doprava_id=1))
    assert oid2 is not None and oid2 != oid1
    s = Session()
    try:
        obj2 = s.get(Objednavka, oid2)
        assert float(obj2.cena_dopravy) == 150.0, "nová objednávka musí nést aktuální cenu dopravy"
        assert float(obj2.celkova_cena) == 2150.0
    finally:
        s.close()


def test_soulad_skladu_a_ledgeru_po_prodeju_prijmu_a_stornu(kc_session):
    """Skladem = počáteční stav + Σ podepsaných pohybů; souhrn stav_po sedí na každém řádku."""
    Session = kc_session
    _pridej_do_kosiku(Session, 1, 3, 2)
    _, oid = _checkout(Session, 1, _payload())
    assert oid is not None

    s = Session()
    try:
        adjust_stock(3, AdminStockAdjustRequest(zmena=4, dovod="Syntetická dodávka"), s.get(Uzivatel, 4), s)
        s.commit()
    finally:
        s.close()

    s = Session()
    try:
        update_status(oid, StatusUpdateRequest(stav=StavObjednavky.stornovana, poznamka="storno po příjmu"),
                        s.get(Uzivatel, 4), s)
        s.commit()
    finally:
        s.close()

    s = Session()
    try:
        for pid, puvodni in POCATECNI_ZASOBY.items():
            parfem = s.get(Parfem, pid)
            soucet = s.scalar(
                select(func.coalesce(func.sum(SkladovyPohyb.zmena), 0)).where(SkladovyPohyb.parfem_id == pid)
            )
            assert parfem.skladem == puvodni + int(soucet), (
                f"parfém {pid}: sklad {parfem.skladem} ≠ počátek {puvodni} + ledger {soucet}"
            )
            # běžný souhrn na každém řádku ledgeru musí sedět
            radky = s.scalars(
                select(SkladovyPohyb).where(SkladovyPohyb.parfem_id == pid).order_by(SkladovyPohyb.pohyb_id)
            ).all()
            behod = puvodni
            for radek in radky:
                behod += radek.zmena
                assert radek.stav_po == behod, (
                    f"parfém {pid}: pohyb {radek.pohyb_id} má stav_po {radek.stav_po} ≠ {behod}"
                )
    finally:
        s.close()
    # parfém 3: −2 prodej, +4 příjem, +2 vrácení ze storna ⇒ 10 + 4 = 14
    # (následný test dvojitého storna pracuje s parfémem 3 a jeho změny se vyruší)
    assert _sklad(Session, 3) == POCATECNI_ZASOBY[3] + 4, "finální zásoba hojného parfému musí sedět"


def test_sekvenni_dvojite_storno_druhe_odmitnuto(kc_session):
    """Druhé storno téže objednávky musí dostat 409 – zboží se vrátí jen jednou."""
    Session = kc_session
    # parfém 3 má po předchozím testu zásobu 14 – dostatek na nákup i vrácení
    _pridej_do_kosiku(Session, 1, 3, 1)
    _, oid = _checkout(Session, 1, _payload())
    assert oid is not None
    pred_stornem = _sklad(Session, 3)

    s = Session()
    try:
        admin = s.get(Uzivatel, 4)
        update_status(oid, StatusUpdateRequest(stav=StavObjednavky.stornovana, poznamka="první storno"), admin, s)
        s.commit()
    finally:
        s.close()

    s = Session()
    try:
        with pytest.raises(HTTPException) as exc:
            update_status(oid, StatusUpdateRequest(stav=StavObjednavky.stornovana, poznamka="druhé storno"),
                            s.get(Uzivatel, 4), s)
        assert exc.value.status_code == 409
        s.rollback()
    finally:
        s.close()

    assert _sklad(Session, 3) == pred_stornem + 1, (
        "první storno vrátí zboží zpět, druhé nesmí vrátit zboží podruhé"
    )
    s = Session()
    try:
        vraceni = s.scalars(
            select(SkladovyPohyb).where(
                SkladovyPohyb.objednavka_id == oid, SkladovyPohyb.typ == TypPohybu.vraceni
            )
        ).all()
        assert len(vraceni) == 1, f"vrácení zapsáno {len(vraceni)}×"
        historie = s.scalars(
            select(HistorieObjednavky).where(
                HistorieObjednavky.objednavka_id == oid, HistorieObjednavky.stav_do == StavObjednavky.stornovana
            )
        ).all()
        assert len(historie) == 1, "do historie se musí storno zapsat právě jednou"
        platba = s.scalar(select(Platba).where(Platba.objednavka_id == oid))
        assert platba.stav == StavPlatby.odmitnuta
    finally:
        s.close()



@pytest.mark.parametrize("storno", [False, True])
def test_soubeh_simulace(kc_session, monkeypatch, storno):
    from concurrent.futures import ThreadPoolExecutor
    from app.config import get_settings
    from app.api.orders import Pokus, simulace

    monkeypatch.setattr(get_settings(), "demo_payments", True)
    Session = kc_session
    _pridej_do_kosiku(Session, 1, 2, 1)
    _, oid = _checkout(Session, 1, _payload())
    assert oid
    with Session() as s:
        o = s.get(Objednavka, oid)
        pokus = Pokus(vysledek="uspech", historie_id=o.historie[-1].historie_id)
        with pytest.raises(HTTPException) as exc:
            simulace(oid, pokus, s.get(Uzivatel, 2), s)
        assert exc.value.status_code == 404

    barrier = threading.Barrier(2)

    def send(cancel):
        with Session() as s:
            user = s.get(Uzivatel, 4 if cancel else 1)
            barrier.wait(5)
            try:
                if cancel:
                    update_status(oid, StatusUpdateRequest(stav=StavObjednavky.stornovana), user, s)
                else:
                    simulace(oid, pokus, user, s)
                return 200
            except HTTPException as exc:
                return exc.status_code

    with ThreadPoolExecutor(2) as pool:
        codes = sorted(pool.map(send, [False, storno]))
    with Session() as s:
        o = s.get(Objednavka, oid)
        if storno:
            assert codes in ([200, 200], [200, 409])
            assert o.stav == StavObjednavky.stornovana
            assert o.platba.stav == (StavPlatby.vracena if codes == [200, 200] else StavPlatby.odmitnuta)
            assert _sklad(Session, 2) == 5
            with pytest.raises(HTTPException) as exc:
                simulace(oid, pokus, s.get(Uzivatel, 1), s)
            assert exc.value.status_code == 409
        else:
            assert codes == [200, 409]
            assert len(o.historie) == 2
            assert o.platba.stav == StavPlatby.zaplacena
            assert o.platba.transakce.startswith("DEMO-")
            assert _sklad(Session, 2) == 4



def test_host_doklad_misto_a_expirace(kc_session, monkeypatch):
    from fastapi.testclient import TestClient
    from app.api.admin import admin_order_detail, list_orders
    from app.api.admin_customers import list_customers
    from app.api.admin_dashboard import dashboard
    from app.api.orders import my_orders
    from app.cli_expire_orders import uvolnit
    from app.config import get_settings
    from app.db import get_db
    from app.main import app

    def spojeni():
        with kc_session() as s:
            yield s

    monkeypatch.setitem(app.dependency_overrides, get_db, spojeni)
    settings = get_settings()
    monkeypatch.setattr(settings, "mail_mode", "test")
    monkeypatch.setattr(settings, "public_url", "http://127.0.0.1:5197")
    monkeypatch.setattr(settings, "demo_payments", True)
    with kc_session() as s:
        s.get(ZpusobDopravy, 2).nazev = "Balíkovna"
        s.commit()
    monkeypatch.setattr(settings, "secure_cookies", True)
    with TestClient(app, base_url="https://testserver") as client, TestClient(app) as cizi:
        url = "/api/guest/orders"
        headers = {"X-Velora": "1"}
        item = {"parfem_id": 2, "pocet": 2}
        cart = "/api/guest/cart/items"
        assert client.post(cart, json=item).status_code == 403
        pridano = client.post(cart, headers=headers, json=item)
        assert pridano.status_code == 200
        assert client.cookies.jar and all(c.secure for c in client.cookies.jar)
        assert client.delete(cart + "/2", headers=headers).json()["polozky"] == []
        assert client.post(cart, headers=headers, json=item).status_code == 200
        data = _payload(2).model_dump(mode="json")
        data.update(kontakt=dict(jmeno="Jana", prijmeni="Testovací", telefon="+420600123456",
                                email="syn1@qa.example.com"), misto_id="1-11000")
        assert client.post(url, headers=headers, json=data).status_code == 422
        data["misto_id"] = "2-11000"
        assert client.post(url, headers=headers, json=dict(data, platba_metoda="dobirka")).status_code == 409
        r = client.post(url, headers=headers, json=data)
        assert r.status_code == 201
        assert len(client.cookies.jar) == 2 and all(c.secure for c in client.cookies.jar)
        order = r.json()
        oid = order["objednavka_id"]
        assert order["celkova_cena"] == 4069
        assert order["dorucovaci_ulice"] == "Šafránová 12"
        assert order["zakaznik_id"] != 1 and order["host"]
        assert "pristup" not in order and "nakup" not in order
        assert client.post(url, headers=headers, json=data).json()["objednavka_id"] == oid
        assert _sklad(kc_session, 2) == 3
        detail = f"{url}/{oid}"
        assert client.get(detail).status_code == 200
        assert cizi.get(detail).status_code == 404
        pokus = dict(vysledek="uspech", historie_id=order["historie"][-1]["historie_id"])
        platba = detail + "/simulation"
        assert cizi.post(platba, headers=headers, json=pokus).status_code == 404
        assert client.post(platba, headers=headers, json=dict(pokus, castka=1)).status_code == 422
        monkeypatch.setattr(settings, "demo_payments", False)
        assert client.post(platba, headers=headers, json=pokus).status_code == 404
        monkeypatch.setattr(settings, "demo_payments", True)
        with kc_session() as s:
            assert my_orders(s.get(Uzivatel, 1), s) == []
            assert len(s.scalars(select(Uzivatel)).all()) == 4
            admin = admin_order_detail(oid, s.get(Uzivatel, 4), s)
            assert admin.host and admin.simulace and admin.misto["typ"] == "Pobočka"
            assert admin.kontakt["email"] == data["kontakt"]["email"]
            spravce = s.get(Uzivatel, 4)
            seznam = list_orders(None, data["kontakt"]["email"], None, None, "id_desc", 1, 10, spravce, s)
            assert seznam.total == 1 and seznam.items[0].host
            assert seznam.items[0].zakaznik_email == data["kontakt"]["email"]
            assert list_customers(None, "registrace_desc", 1, 10, spravce, s).total == 4
            prehled = dashboard(None, None, spravce, s)
            assert prehled.zakazniku_celkem == 4 and prehled.trzby_zaplacene == 0
            assert uvolnit(s) == 0
            o = s.get(Objednavka, oid)
            o.nakup = dict(o.nakup, rezervace_do="2020-01-01T00:00:00")
            s.commit()
        assert client.post(platba, headers=headers, json=pokus).status_code == 409
        with kc_session() as s:
            assert uvolnit(s, True) == 1
            assert uvolnit(s, True) == 0
            assert _sklad(kc_session, 2) == 5
            o = s.get(Objednavka, oid)
            o.nakup = dict(o.nakup, pristup_do="2020-01-01T00:00:00")
            s.commit()
        assert client.get(detail).status_code == 404
        from app.mail import zpracuj
        with kc_session() as s:
            posta = []
            while zpracuj(s, posta):
                pass
            assert len(posta) == 2  # nákup hosta + automatické storno
            for msg in posta:
                assert str(msg["To"]) == data["kontakt"]["email"]
                assert f"/host/objednavka/{oid}" in msg.get_body(("plain",)).get_content()


def test_soubeh_obnovy_a_fronty(kc_session, monkeypatch):
    import secrets
    from concurrent.futures import ThreadPoolExecutor
    from fastapi import Request
    from app.api.passwords import Reset, obnovit
    from app.config import get_settings
    from app.limits import omez
    from app.mail import zpracuj
    from app.outbox import OBNOVA, zarad

    monkeypatch.setattr(get_settings(), "mail_mode", "test")
    monkeypatch.setattr(get_settings(), "public_url", "http://127.0.0.1:5197")
    with kc_session() as s:
        zarad(s, OBNOVA, ucet=1)
        s.commit()
    posta = []

    def soubezne(akce):
        bariera = threading.Barrier(2, timeout=10)

        def pokus(_):
            with kc_session() as db:
                bariera.wait()
                try:
                    return akce(db)
                except HTTPException as e:
                    return e.status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            return list(pool.map(pokus, range(2)))

    assert sorted(soubezne(lambda db: zpracuj(db, posta))) == [False, True]
    assert len(posta) == 1
    kod = posta.pop().get_body(("plain",)).get_content().split("/nove-heslo#")[1].splitlines()[0]

    def zmena(db):
        hodnota = secrets.token_urlsafe(24) + "a1"
        data = Reset(kod=kod, nove=hodnota, potvrzeni=hodnota)
        obnovit(data, Request({"type": "http", "client": ("127.0.0.1", 13306)}), db)
        return 204

    assert sorted(soubezne(zmena)) == [204, 400]
    assert sorted(soubezne(lambda db: omez(db, "test", "sdileny", 1) or 200)) == [200, 429]
    with kc_session() as s:
        assert zpracuj(s, posta) and not zpracuj(s, posta)
        assert len(posta) == 1 and "Změna" in posta[0]["Subject"]


@pytest.mark.parametrize("stav", ["po_lhute", "zaplaceno", "dobirka"])
def test_expirace_a_platba(kc_session, monkeypatch, stav):
    from concurrent.futures import ThreadPoolExecutor
    from app.api.orders import Pokus, simulace
    from app.cli_expire_orders import uvolnit
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "demo_payments", True)
    _pridej_do_kosiku(kc_session, 1, 2, 1)
    data = _payload()
    if stav == "dobirka":
        data.platba_metoda = MetodaPlatby.dobirka
    _, oid = _checkout(kc_session, 1, data)
    assert oid
    with kc_session() as s:
        o = s.get(Objednavka, oid)
        pokus = Pokus(vysledek="uspech", historie_id=o.historie[-1].historie_id)
        if stav == "zaplaceno":
            simulace(oid, pokus, s.get(Uzivatel, 1), s)
        if stav == "dobirka":
            assert "rezervace_do" not in o.nakup
        # Ani chybně přidaná lhůta neopravňuje k vrácení dobírky.
        o.nakup = dict(o.nakup, rezervace_do="2020-01-01T00:00:00")
        s.commit()

    start = threading.Barrier(3)

    def spust(platit):
        with kc_session() as s:
            start.wait(5)
            if platit:
                with pytest.raises(HTTPException) as chyba:
                    simulace(oid, pokus, s.get(Uzivatel, 1), s)
                assert chyba.value.status_code == 409
                return 0
            return uvolnit(s, True)

    vratit = int(stav == "po_lhute")
    with ThreadPoolExecutor(3) as pool:
        assert sum(pool.map(spust, [True, False, False])) == vratit
    with kc_session() as s:
        assert uvolnit(s, True) == 0
        o = s.get(Objednavka, oid)
        assert o.stav == {"po_lhute": StavObjednavky.stornovana,
                          "zaplaceno": StavObjednavky.zaplacena, "dobirka": StavObjednavky.nova}[stav]
        assert o.platba.stav == {"po_lhute": StavPlatby.odmitnuta,
                                 "zaplaceno": StavPlatby.zaplacena, "dobirka": StavPlatby.cekajici}[stav]
        assert _sklad(kc_session, 2) == 4 + vratit
        assert len(s.scalars(select(SkladovyPohyb).where(
            SkladovyPohyb.objednavka_id == oid, SkladovyPohyb.typ == TypPohybu.vraceni
        )).all()) == vratit
