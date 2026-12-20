"""
Administrace – ochrana rolí, přechody stavů, storno s vrácením zásob.

SQLite ověří: rozhodování rolí (403), povolené/zakázané přechody, zápis do
historie_objednavky, návrat zásob přes ledger, přepočet platby, rollback.
Co SQLite NEOVĚŘÍ: chování při současném PATCH téže objednávky ze dvou
adminů (MySQL zámek + transakce) – pokryto až integračním testem.
"""
import pytest

from app.models import (
    HistorieObjednavky,
    Objednavka,
    Parfem,
    Platba,
    SkladovyPohyb,
    StavObjednavky,
    StavPlatby,
    TypPohybu,
)

from conftest import checkout, pridat_do_kosiku


def _objednavka(client, zakaznik):
    """Vytvoří zákaznickou objednávku (2 ks -> 5089 Kč) a vrátí její id.

    Ověřuje i kódy přidání do košíku – aby selhání helperu neproběhlo tiše
    a checkout pak nenápadně padal na prázdném košíku.
    """
    r1 = pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=1, pocet=1)
    assert r1.status_code == 200, f"add parfem 1: {r1.status_code} {r1.text}"
    r2 = pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=3, pocet=1)
    assert r2.status_code == 200, f"add parfem 3: {r2.status_code} {r2.text}"
    r = checkout(client, zakaznik["hlicky"])
    assert r.status_code == 201, r.text
    return r.json()["objednavka_id"]


def _zmen_stav(client, admin, oid, stav, poznamka=None):
    telo = {"stav": stav}
    if poznamka is not None:
        telo["poznamka"] = poznamka
    return client.patch(f"/api/admin/orders/{oid}/status", json=telo, headers=admin["hlicky"])


# ---------------------------------------------------------------------------
# ochrana rolí
# ---------------------------------------------------------------------------


def test_zakaznik_se_nedostane_na_admin_endpointy(client, zakaznik):
    assert client.get("/api/admin/orders", headers=zakaznik["hlicky"]).status_code == 403
    assert client.get("/api/admin/orders/1", headers=zakaznik["hlicky"]).status_code == 403
    assert client.patch(
        "/api/admin/orders/1/status", json={"stav": "zaplacena"}, headers=zakaznik["hlicky"]
    ).status_code == 403


def test_anonym_se_nedostane_na_admin_endpointy(client):
    assert client.get("/api/admin/orders").status_code == 401
    assert client.patch("/api/admin/orders/1/status", json={"stav": "zaplacena"}).status_code == 401


def test_deaktivovany_admin_ztrati_pristup(client, session, admin):
    """Token je ještě platný, ale účet byl vypnutý – API ho musí odmítnout."""
    from app.models import Uzivatel

    session.get(Uzivatel, admin["uzivatel_id"]).aktivni = 0
    session.commit()
    assert client.get("/api/admin/orders", headers=admin["hlicky"]).status_code == 401


# ---------------------------------------------------------------------------
# přehled a detail
# ---------------------------------------------------------------------------


def test_admin_seznam_vidi_vsechny_objednavky(client, admin):
    """Seedová objednávka #1 (zákazník Jan) – admin ji bez problémů vidí."""
    r = client.get("/api/admin/orders", headers=admin["hlicky"])
    assert r.status_code == 200
    data = r.json()
    assert data["total"] >= 1
    rad = next(x for x in data["items"] if x["objednavka_id"] == 1)
    assert rad["zakaznik_jmeno"] == "Jan"
    assert rad["zakaznik_email"] == "jan@example.com"
    assert rad["stav"] == "dorucena"
    assert rad["doprava_nazev"] == "PPL – doručení na adresu"


def test_admin_seznam_filtr_stav(client, admin, zakaznik):
    oid = _objednavka(client, zakaznik)
    r = client.get("/api/admin/orders", params={"stav": "nova"}, headers=admin["hlicky"])
    assert r.status_code == 200
    assert [x["objednavka_id"] for x in r.json()["items"]] == [oid]
    r2 = client.get("/api/admin/orders", params={"stav": "dorucena"}, headers=admin["hlicky"])
    assert 1 in [x["objednavka_id"] for x in r2.json()["items"]]


def test_admin_detail_libovolne_objednavky(client, admin):
    r = client.get("/api/admin/orders/1", headers=admin["hlicky"])
    assert r.status_code == 200
    assert r.json()["zakaznik_id"] == 1
    assert r.json()["platba"]["stav"] == "zaplacena"


def test_admin_detail_neexistujici_404(client, admin):
    assert client.get("/api/admin/orders/999999", headers=admin["hlicky"]).status_code == 404


def test_admin_zmena_stavu_neexistujici_404(client, admin):
    assert _zmen_stav(client, admin, 999999, "zaplacena").status_code == 404


# ---------------------------------------------------------------------------
# přechody stavů
# ---------------------------------------------------------------------------


def test_prechod_nova_na_zaplacena_zvedne_platbu(client, session, admin, zakaznik):
    oid = _objednavka(client, zakaznik)
    r = _zmen_stav(client, admin, oid, "zaplacena", poznamka="uhrada pri prevzeti")
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["stav"] == "zaplacena"
    assert data["platba"]["stav"] == "zaplacena"
    assert data["platba"]["datum_platby"] is not None
    assert len(data["historie"]) == 2
    assert data["historie"][-1]["stav_od"] == "nova"
    assert data["historie"][-1]["stav_do"] == "zaplacena"
    assert data["historie"][-1]["uzivatel_id"] == admin["uzivatel_id"]
    assert session.get(Platba, data["platba"]["platba_id"]).datum_platby is not None


def test_ilegalni_prechod_nova_na_dorucena_je_409(client, session, admin, zakaznik):
    oid = _objednavka(client, zakaznik)
    r = _zmen_stav(client, admin, oid, "dorucena")
    assert r.status_code == 409
    assert session.get(Objednavka, oid).stav == StavObjednavky.nova


def test_ilegalni_prechod_odeslana_na_zaplacena_zpet_je_409(client, admin, zakaznik):
    oid = _objednavka(client, zakaznik)
    _zmen_stav(client, admin, oid, "zaplacena")
    _zmen_stav(client, admin, oid, "odeslana")
    assert _zmen_stav(client, admin, oid, "zaplacena").status_code == 409


def test_full_retezec_nova_zaplacena_odeslana_dorucena(client, admin, zakaznik):
    oid = _objednavka(client, zakaznik)
    for stav in ("zaplacena", "odeslana", "dorucena"):
        r = _zmen_stav(client, admin, oid, stav)
        assert r.status_code == 200, r.text
        assert r.json()["stav"] == stav
    assert _zmen_stav(client, admin, oid, "stornovana").status_code == 409
    hist = client.get(f"/api/admin/orders/{oid}", headers=admin["hlicky"]).json()["historie"]
    assert [h["stav_do"] for h in hist] == ["nova", "zaplacena", "odeslana", "dorucena"]


def test_terminalni_stav_seed_objednavky_se_neda_zmenit(client, admin):
    """Seedová objednávka #1 je doručena – jakýkoli další přechod musí být 409."""
    assert _zmen_stav(client, admin, 1, "stornovana").status_code == 409
    assert _zmen_stav(client, admin, 1, "zaplacena").status_code == 409


def test_storno_vraci_zbozi_na_sklad_a_ledger(client, session, admin, zakaznik):
    oid = _objednavka(client, zakaznik)
    r = _zmen_stav(client, admin, oid, "stornovana", poznamka="zákazník požadoval storno")
    assert r.status_code == 200, r.text
    assert r.json()["stav"] == "stornovana"
    # zboží se vrací na sklad (parfém 1: 18 → 17 → 18; parfém 3: 13 → 12 → 13)
    assert session.get(Parfem, 1).skladem == 18
    assert session.get(Parfem, 3).skladem == 13
    navraty = (
        session.query(SkladovyPohyb)
        .filter_by(objednavka_id=oid, typ=TypPohybu.vraceni)
        .order_by(SkladovyPohyb.pohyb_id)
        .all()
    )
    assert [(p.parfem_id, p.zmena, p.stav_po) for p in navraty] == [(1, 1, 18), (3, 1, 13)]
    assert navraty[0].uzivatel_id == admin["uzivatel_id"]
    # čekající platba končí jako odmítnutá – nikdy ne jako zaplacená
    assert session.query(Platba).filter_by(objednavka_id=oid).one().stav == StavPlatby.odmitnuta


def test_storno_po_zaplacene_platbe_dela_vracena(client, session, admin, zakaznik):
    oid = _objednavka(client, zakaznik)
    _zmen_stav(client, admin, oid, "zaplacena")
    r = _zmen_stav(client, admin, oid, "stornovana")
    assert r.status_code == 200
    assert session.query(Platba).filter_by(objednavka_id=oid).one().stav == StavPlatby.vracena


def test_storno_po_odeslani_neni_pripustne(client, admin, zakaznik):
    oid = _objednavka(client, zakaznik)
    _zmen_stav(client, admin, oid, "zaplacena")
    _zmen_stav(client, admin, oid, "odeslana")
    assert _zmen_stav(client, admin, oid, "stornovana").status_code == 409


def test_storno_terminalni(client, admin, zakaznik):
    oid = _objednavka(client, zakaznik)
    _zmen_stav(client, admin, oid, "stornovana")
    assert _zmen_stav(client, admin, oid, "zaplacena").status_code == 409
    assert _zmen_stav(client, admin, oid, "stornovana").status_code == 409


def test_storno_rollback_pri_chybe(client, session, admin, zakaznik, monkeypatch):
    """Pokud selže zápis ledgeru uprostřed transakce, MUSÍ se celé storno
    otočit zpět – sklad i stav objednávky zůstávají netknuté.

    Chybu simujeme deterministicky: konstruktor SkladovyPohyb v modulu
    admin API zahodí RuntimeError až po tom, co už byl parfém v paměti
    navýšen o zpět vrácené zboží. Rollback musí zrušit i toto navýšení.
    """

    class _PadajiciPohyb:
        def __init__(self, *args, **kwargs):
            raise RuntimeError("simulovaná chyba databáze")

    oid = _objednavka(client, zakaznik)
    from app.api import admin as admin_api

    monkeypatch.setattr(admin_api, "SkladovyPohyb", _PadajiciPohyb)
    with pytest.raises(RuntimeError):
        _zmen_stav(client, admin, oid, "stornovana")

    # nic se nesmí stát – objednávka zůstává nova, zboží nevráceno na sklad
    assert session.get(Objednavka, oid).stav == StavObjednavky.nova
    assert session.get(Parfem, 1).skladem == 17
    assert session.get(Parfem, 3).skladem == 12
    # selhání storna nesmí zanechat žádný VRACENI pohyb (pocetni prodej ruchy
    # z checkoutu tamsamozřejmě zůstávají – ty počítáme zvlášť, proto filtr podle typu)
    assert session.query(SkladovyPohyb).filter_by(objednavka_id=oid, typ=TypPohybu.vraceni).count() == 0


def test_zmeny_stavu_se_zapiji_do_historie(client, session, admin, zakaznik):
    oid = _objednavka(client, zakaznik)
    _zmen_stav(client, admin, oid, "zaplacena")
    _zmen_stav(client, admin, oid, "odeslana")
    radky = (
        session.query(HistorieObjednavky)
        .filter_by(objednavka_id=oid)
        .order_by(HistorieObjednavky.historie_id)
        .all()
    )
    assert [(h.stav_od, h.stav_do) for h in radky] == [
        (None, StavObjednavky.nova),
        (StavObjednavky.nova, StavObjednavky.zaplacena),
        (StavObjednavky.zaplacena, StavObjednavky.odeslana),
    ]


def test_zakaznik_vidi_cerstvy_stav_po_zmene(client, admin, zakaznik):
    """Zákazník musí po změně stavu vidět čerstvý stav ve své historii i detail."""
    oid = _objednavka(client, zakaznik)
    _zmen_stav(client, admin, oid, "zaplacena")
    seznam = client.get("/api/orders", headers=zakaznik["hlicky"]).json()
    assert seznam[0]["stav"] == "zaplacena"
    detail = client.get(f"/api/orders/{oid}", headers=zakaznik["hlicky"]).json()
    assert detail["platba"]["stav"] == "zaplacena"


def test_status_update_validace(client, admin, zakaznik):
    oid = _objednavka(client, zakaznik)
    assert client.patch(
        f"/api/admin/orders/{oid}/status",
        json={"stav": "neexistujici_stav"},
        headers=admin["hlicky"],
    ).status_code == 422
    assert client.patch(
        f"/api/admin/orders/{oid}/status",
        json={"stav": "zaplacena", "poznamka": "x" * 256},
        headers=admin["hlicky"],
    ).status_code == 422


def test_admin_list_paginace(client, admin, zakaznik):
    for _ in range(3):
        _objednavka(client, zakaznik)
    r = client.get("/api/admin/orders", params={"page_size": 2, "page": 1}, headers=admin["hlicky"])
    data = r.json()
    assert len(data["items"]) == 2
    assert data["page"] == 1 and data["pages"] >= 2
    assert data["total"] >= 4  # 1 seedová + 3 nové
    r2 = client.get("/api/admin/orders", params={"page": 2, "page_size": 2}, headers=admin["hlicky"])
    assert len(r2.json()["items"]) >= 1
    assert r2.json()["items"][0]["objednavka_id"] != data["items"][0]["objednavka_id"]
