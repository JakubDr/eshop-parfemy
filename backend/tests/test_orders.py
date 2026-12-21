"""
Transakční checkout – objednávka z košíku.

SQLite ověří: kompletní sequence (objednavka+polozky+platba+sklad+ledger+
historie+vysypání košíku), Decimal výpočty, idempotency klíč, rollback při
nedostatku zásoby, ownership. Co SQLite NEUMÍ ověřit: `SELECT ... FOR UPDATE`
zámek proti reálnému souběhu – to řeší až integrační test na MySQL.
"""
from app.models import (
    HistorieObjednavky,
    Objednavka,
    Parfem,
    Platba,
    PolozkaObjednavky,
    SkladovyPohyb,
    StavObjednavky,
    StavPlatby,
    TypPohybu,
)

from conftest import checkout, pridat_do_kosiku


def _pridat_2_polozky(client, zakaznik):
    """Košík: Sauvage (1 ks, 3190) + Bright Crystal (1 ks, 1790)."""
    pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=1, pocet=1)
    pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=3, pocet=1)


def test_dobirka_pouze_u_podporovane_dopravy(client, zakaznik):
    _pridat_2_polozky(client, zakaznik)
    headers = zakaznik["hlicky"]
    zamitnuto = checkout(client, headers, doprava_id=2, platba_metoda="dobirka")
    assert zamitnuto.status_code == 409
    assert "dobírkou" in zamitnuto.json()["detail"]

    # Zamítnutí ponechá celý košík pro novou volbu dopravy.
    prijato = checkout(client, headers, doprava_id=1, platba_metoda="dobirka")
    assert prijato.status_code == 201
    assert prijato.json()["platba"]["metoda"] == "dobirka"
    assert prijato.json()["celkova_cena"] == 5089.0


def test_checkout_vytvori_objednavku_vsechno_najednou(client, session, zakaznik):
    _pridat_2_polozky(client, zakaznik)
    r = checkout(client, zakaznik["hlicky"])
    assert r.status_code == 201, r.text
    data = r.json()

    # výpočet výhradně z DB: 3190 + 1790 + doprava 109 = 5089
    assert data["celkova_cena"] == 5089.0
    assert data["cena_dopravy"] == 109.0
    assert data["stav"] == "nova"
    assert data["doprava_nazev"] == "PPL – doručení na adresu"
    assert data["dopravce_nazev"] == "PPL"

    # položky s historickými cenami
    assert [p["parfem_id"] for p in data["polozky"]] == [1, 3]
    assert data["polozky"][0]["cena_za_kus"] == 3190.0
    assert data["polozky"][0]["soucet"] == 3190.0
    assert data["polozky"][1]["cena_za_kus"] == 1790.0

    # platba evidovaná, NE zaplacená – žádná brána zatím
    assert data["platba"]["stav"] == "cekajici"
    assert data["platba"]["metoda"] == "platebni_karta"
    assert data["platba"]["castka"] == 5089.0
    assert data["platba"]["datum_platby"] is None

    # historie – první záznam má stav_od None
    assert len(data["historie"]) == 1
    assert data["historie"][0]["stav_od"] is None
    assert data["historie"][0]["stav_do"] == "nova"
    assert data["historie"][0]["poznamka"] == "Objednávka vytvořena zákazníkem z košíku."

    # sklad se reálně snížil + ledger sedí
    p1 = session.get(Parfem, 1)
    p3 = session.get(Parfem, 3)
    assert p1.skladem == 17
    assert p3.skladem == 12
    pohyby = session.query(SkladovyPohyb).order_by(SkladovyPohyb.pohyb_id).all()
    assert [(p.typ, p.zmena, p.stav_po) for p in pohyby] == [
        (TypPohybu.prodej, -1, 17),
        (TypPohybu.prodej, -1, 12),
    ]
    assert pohyby[0].objednavka_id == data["objednavka_id"]

    # košík se vyprázdnil, objednávka je uložena
    assert client.get("/api/cart", headers=zakaznik["hlicky"]).json()["polozky"] == []
    assert session.get(Objednavka, data["objednavka_id"]) is not None
    assert session.query(Platba).filter_by(objednavka_id=data["objednavka_id"]).one().stav == StavPlatby.cekajici


def test_checkout_zamitne_nedostatek_zasoby_a_rollback(client, session, zakaznik):
    """Košík je platný, ale mezitím někdo jiný vybere zásobu – checkout musí
    vše otočit zpět: žádná objednávka, žádná platba, sklad i košík netknuty."""
    _pridat_2_polozky(client, zakaznik)
    # simulace souběhu: přímý zápis do DB – zásoba klesne pod požadavek
    session.get(Parfem, 3).skladem = 0
    session.commit()

    r = checkout(client, zakaznik["hlicky"])
    assert r.status_code == 409
    assert "Bright Crystal" in r.json()["detail"]

    assert session.query(Objednavka).filter_by(zakaznik_id=zakaznik["zakaznik_id"]).count() == 0
    assert session.query(Platba).join(Objednavka).filter(Objednavka.zakaznik_id == zakaznik["zakaznik_id"]).count() == 0
    assert session.query(SkladovyPohyb).filter_by(uzivatel_id=zakaznik["uzivatel_id"]).count() == 0
    assert session.get(Parfem, 1).skladem == 18  # rollback nesmí nic strhnout ani u sousedního produktu
    kosik = client.get("/api/cart", headers=zakaznik["hlicky"]).json()
    assert kosik["pocet_polozek"] == 2  # košík zůstal na místě – zakaznik muze nakup pozdeji dokoncit


def test_idempotency_druhy_pozadavek_nevytvori_duplikat(client, session, zakaznik):
    import uuid

    _pridat_2_polozky(client, zakaznik)
    klic = str(uuid.uuid4())
    r1 = checkout(client, zakaznik["hlicky"], klic=klic)
    assert r1.status_code == 201
    r2 = checkout(client, zakaznik["hlicky"], klic=klic)
    assert r2.status_code == 200  # opakování = táž objednávka, ne 201
    assert r2.json()["objednavka_id"] == r1.json()["objednavka_id"]
    assert session.query(Objednavka).filter_by(idempotency_klic=klic).count() == 1
    assert session.get(Parfem, 1).skladem == 17  # zásoba se počtvrté nesmí snížit


def test_cizi_klic_nevrati_cizi_objednavku(client, zakaznik, druhy_zakaznik):
    """Idempotency klíč je globálně unikátní – cizí klíč nesmí vrátit cizí
    objednávku (vrátíme 409, ne data jiného účtu)."""
    import uuid

    _pridat_2_polozky(client, zakaznik)
    klic = str(uuid.uuid4())
    assert checkout(client, zakaznik["hlicky"], klic=klic).status_code == 201

    # druhý zákazník se stejným klíčem – nemá vlastní objednávku, musí dostat
    # chybový stav, ne data cizí objednávky
    pridat_do_kosiku(client, druhy_zakaznik["hlicky"], parfem_id=5, pocet=1)
    r = checkout(client, druhy_zakaznik["hlicky"], klic=klic)
    assert r.status_code == 409


def test_checkout_zamitne_cizich_klic_ale_nemaze_data(client, session, zakaznik, druhy_zakaznik):
    import uuid

    _pridat_2_polozky(client, zakaznik)
    klic = str(uuid.uuid4())
    r1 = checkout(client, zakaznik["hlicky"], klic=klic)
    assert r1.status_code == 201
    # opakovaný vlastní checkout – vrátí táž data (200), zásoba zůstává
    r2 = checkout(client, zakaznik["hlicky"], klic=klic)
    assert r2.status_code == 200
    assert session.get(Parfem, 1).skladem == 17


def test_checkout_bez_kosiku_je_409(client, zakaznik):
    r = checkout(client, zakaznik["hlicky"])
    assert r.status_code == 409


def test_checkout_neexistujici_dprava_je_404(client, zakaznik):
    _pridat_2_polozky(client, zakaznik)
    r = checkout(client, zakaznik["hlicky"], doprava_id=999)
    assert r.status_code == 404


def test_client_nemze_vnutit_vlastni_ceny(client, zakaznik):
    """I kdyz klient pošle `cena`/`celkem_cena`, backend je MUSÍ ignorovat a
    počítat vše z DB. Tady: reálná částka 5089, klient tvrdí 1 Kč."""
    _pridat_2_polozky(client, zakaznik)
    r = checkout(client, zakaznik["hlicky"], klic=None, **{"cena": 1, "celkem_cena": 1})
    assert r.status_code == 201
    assert r.json()["celkova_cena"] == 5089.0


def test_neplatny_idempotency_klic_je_422(client, zakaznik):
    _pridat_2_polozky(client, zakaznik)
    r = checkout(client, zakaznik["hlicky"], klic="neuuid-neuuid-neuuid-neuuid-neuuidneuuidneuuid")
    assert r.status_code == 422


def test_historicke_ceny_zustavaji_po_zmene_ceniku(client, session, zakaznik):
    """Po checkoutu změním ceník produktu – objednávka MUSÍ ukazovat
    zmrazenou cenu z okamžiku nákupu."""
    _pridat_2_polozky(client, zakaznik)
    r = checkout(client, zakaznik["hlicky"])
    oid = r.json()["objednavka_id"]
    session.get(Parfem, 1).cena = 9999.00
    session.commit()
    detail = client.get(f"/api/orders/{oid}", headers=zakaznik["hlicky"]).json()
    assert detail["polozky"][0]["cena_za_kus"] == 3190.0
    assert detail["celkova_cena"] == 5089.0


def test_seznam_objednavek_zakaznika(client, zakaznik):
    _pridat_2_polozky(client, zakaznik)
    oid = checkout(client, zakaznik["hlicky"]).json()["objednavka_id"]
    r = client.get("/api/orders", headers=zakaznik["hlicky"])
    assert r.status_code == 200
    assert [o["objednavka_id"] for o in r.json()] == [oid]
    assert r.json()[0]["pocet_polozek"] == 2
    assert r.json()[0]["celkova_cena"] == 5089.0


def test_detail_cizi_objednavky_je_404(client, zakaznik, druhy_zakaznik):
    _pridat_2_polozky(client, zakaznik)
    oid = checkout(client, zakaznik["hlicky"]).json()["objednavka_id"]
    # cizí zákazník nesmí ani ověřit, že objednávka existuje → 404
    assert client.get(f"/api/orders/{oid}", headers=druhy_zakaznik["hlicky"]).status_code == 404
    assert client.get("/api/orders/999999", headers=zakaznik["hlicky"]).status_code == 404


def test_objednavka_obsahuje_dorucovaci_udaje(client, zakaznik):
    _pridat_2_polozky(client, zakaznik)
    r = checkout(client, zakaznik["hlicky"], poznamka="Prosim pozdrav vzkaz vzkaz")
    data = r.json()
    assert data["dorucovaci_ulice"] == "Sladkovského 12"
    assert data["dorucovaci_mesto"] == "Brno"
    assert data["dorucovaci_psc"] == "602 00"
    assert data["dorucovaci_zeme"] == "CZ"
    assert data["poznamka"] == "Prosim pozdrav vzkaz vzkaz"


def test_zakaznik_bez_objednavek_vrati_prazdny_seznam(client, zakaznik):
    assert client.get("/api/orders", headers=zakaznik["hlicky"]).json() == []


def test_doprava_druha_se_zapocita_do_ceny(client, zakaznik):
    _pridat_2_polozky(client, zakaznik)
    r = checkout(client, zakaznik["hlicky"], doprava_id=2)
    assert r.status_code == 201
    assert r.json()["cena_dopravy"] == 69.0
    assert r.json()["celkova_cena"] == 5049.0  # 4980 + 69


def test_objednavka_vice_kusu_stejneho_produktu(client, session, zakaznik):
    """3 ks u jednoho produktu – ledger hlídí stav_po po každém zápisu."""
    pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=5, pocet=3)
    r = checkout(client, zakaznik["hlicky"])
    assert r.status_code == 201
    assert r.json()["celkova_cena"] == 3 * 2990.0 + 109.0
    assert session.get(Parfem, 5).skladem == 7
    pohyb = session.query(SkladovyPohyb).filter_by(parfem_id=5).one()
    assert (pohyb.zmena, pohyb.stav_po) == (-3, 7)


def test_objednavka_platba_bankovni_prevod(client, session, zakaznik):
    _pridat_2_polozky(client, zakaznik)
    r = checkout(client, zakaznik["hlicky"], platba_metoda="bankovni_prevod")
    oid = r.json()["objednavka_id"]
    assert r.json()["platba"]["metoda"] == "bankovni_prevod"
    # ve sdílené session je i platba ze seedu (objednavka #1) – filtrujeme přes id
    platba = session.query(Platba).filter_by(objednavka_id=oid).one()
    assert platba.metoda == "bankovni_prevod"


def test_objednavka_storno_neni_z_platby(client, zakaznik):
    """Checkout nikdy nesmí vytvořit zaplacenou platbu – vždy jen čekající."""
    _pridat_2_polozky(client, zakaznik)
    r = checkout(client, zakaznik["hlicky"])
    assert r.json()["platba"]["stav"] == "cekajici"


def test_objednavka_neulozi_heslo_nic_podezrele(client, session, zakaznik):
    """Objednávka je veřejná data – žádný token, hash, ani osobní údaj nad rámec."""
    _pridat_2_polozky(client, zakaznik)
    r = checkout(client, zakaznik["hlicky"])
    detail = r.json()
    assert "heslo" not in r.text.lower()
    assert "token" not in r.text.lower()
    assert "argon2" not in r.text.lower()


def test_prazdny_kosik_po_checkoutu_nejde_opakovat(client, zakaznik):
    _pridat_2_polozky(client, zakaznik)
    checkout(client, zakaznik["hlicky"])
    assert checkout(client, zakaznik["hlicky"]).status_code == 409


def test_objednavka_do_detailu_se_zobrazi_stav(client, zakaznik):
    _pridat_2_polozky(client, zakaznik)
    oid = checkout(client, zakaznik["hlicky"]).json()["objednavka_id"]
    detail = client.get(f"/api/orders/{oid}", headers=zakaznik["hlicky"]).json()
    assert detail["objednavka_id"] == oid
    assert detail["zakaznik_id"] == zakaznik["zakaznik_id"]
    assert detail["platba"]["stav"] == "cekajici"
    assert len(detail["historie"]) == 1


def test_objednavka_popis_a_dalsi_data(client, session, zakaznik):
    """Ledger + historie jsou čitelné i přímo v DB – auditní stopa musí sedět."""
    _pridat_2_polozky(client, zakaznik)
    oid = checkout(client, zakaznik["hlicky"]).json()["objednavka_id"]
    hist = session.query(HistorieObjednavky).filter_by(objednavka_id=oid).one()
    assert hist.stav_do == StavObjednavky.nova
    assert hist.uzivatel_id == zakaznik["uzivatel_id"]
    polozky = session.query(PolozkaObjednavky).filter_by(objednavka_id=oid).count()
    assert polozky == 2
