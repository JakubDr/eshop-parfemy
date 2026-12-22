"""
Testy administrace fáze 7 (SQLite unit).

Pokrývá:
- řízení přístupu na všechny nové routy (bez tokenu 401, zákazník 403),
- zákazníky (výpis, hledání, řazení, stránkování, detail, úprava,
  deaktivace zabije vydané tokeny, ochrana vlastního účtu),
- objednávky (hledání, datumové okno, řazení, detail se zákazníkem,
  koncové stavy, storno exactly-once + platba odmitnuta/vracena),
- produkty a sklad (výpis s filtry, vytvoření přes ledger, úprava,
  korekce s povinným důvodem, záporná zásoba, strop SMALLINT,
  změna ceny nesmí ovlivnit staré objednávky),
- přehled (karty proti ručně spočteným hodnotám, denní řada, validace období).
"""
import secrets

import pytest
from app.models import Uzivatel, UzivatelRole, Zakaznik
from app.security import hash_heslo
from app.timeutil import utc_now_naive

from tests.conftest import checkout, pridat_do_kosiku

TEST_HESLO = secrets.token_urlsafe(24) + "a1"

# ROUTY: (metoda, cesta, tělo nebo None) – všechna vyžadují admin roli.
ROUTY_401_403 = [
    ("get", "/api/admin/prehled", None),
    ("get", "/api/admin/customers", None),
    ("get", "/api/admin/customers/1", None),
    ("patch", "/api/admin/customers/1", {"telefon": "+420 700 000 000"}),
    ("post", "/api/admin/customers/1/deactivate", None),
    ("post", "/api/admin/customers/1/activate", None),
    ("patch", "/api/admin/orders/1/status", {"stav": "zaplacena"}),
    ("get", "/api/admin/orders", None),
    ("get", "/api/admin/orders/1", None),
    ("get", "/api/admin/products", None),
    ("get", "/api/admin/products/1", None),
    ("post", "/api/admin/products", {
        "nazev": "Novy test", "znacka_id": 1, "kategorie_id": 1,
        "koncentrace": "EDP", "objem_ml": 50, "cena": 100, "pocetni_zasoba": 0,
    }),
    ("patch", "/api/admin/products/1", {"cena": 100}),
    ("post", "/api/admin/products/1/stock", {"zmena": 1, "dovod": "testovaci duvod"}),
    ("get", "/api/admin/stock/pohyby", None),
]

# ROUTY_401_403 minus PATCH status (ten by administrátorovi vrátil 409 –
# dorucena je koncový stav) a minus routy měnící data, které testují jinde.
ROUTY_ADMIN_PROJDE = [
    ("get", "/api/admin/prehled", None),
    ("get", "/api/admin/customers", None),
    ("get", "/api/admin/customers/1", None),
    ("patch", "/api/admin/customers/1", {"telefon": "+420 700 000 000"}),
    ("post", "/api/admin/customers/1/deactivate", None),
    ("post", "/api/admin/customers/1/activate", None),
    ("get", "/api/admin/orders", None),
    ("get", "/api/admin/orders/1", None),
    ("get", "/api/admin/products", None),
    ("get", "/api/admin/products/1", None),
    ("post", "/api/admin/products", {
        "nazev": "Novy test", "znacka_id": 1, "kategorie_id": 1,
        "koncentrace": "EDP", "objem_ml": 50, "cena": 100, "pocetni_zasoba": 0,
    }),
    ("patch", "/api/admin/products/1", {"cena": 100}),
    ("post", "/api/admin/products/1/stock", {"zmena": 1, "dovod": "testovaci duvod"}),
    ("get", "/api/admin/stock/pohyby", None),
]


@pytest.mark.parametrize("metoda, cesta, telo", ROUTY_401_403)
def test_neprihlaseny_nema_pristup(client, metoda, cesta, telo):
    """Bez tokenu je Access-to-k anything zakázán 401 – i čtení."""
    r = client.request(metoda, cesta, json=telo)
    assert r.status_code == 401, (metoda, cesta, r.status_code)


@pytest.mark.parametrize("metoda, cesta, telo", ROUTY_401_403)
def test_zakaznik_nema_pristup(client, zakaznik, metoda, cesta, telo):
    """Registrovaný zákazník je přihlášený, ale rolí není admin → 403."""
    r = client.request(metoda, cesta, json=telo, headers=zakaznik["hlicky"])
    assert r.status_code == 403, (metoda, cesta, r.status_code, r.text)


@pytest.mark.parametrize("metoda, cesta, telo", ROUTY_ADMIN_PROJDE)
def test_admin_smi_pouzitelne_operace(client, admin, zakaznik, metoda, cesta, telo):
    """Administrátor se na všech routách dostane přes řízení přístupu."""
    r = client.request(metoda, cesta, json=telo, headers=admin["hlicky"])
    assert r.status_code in (200, 201, 404), (metoda, cesta, r.status_code, r.text)


# =========================================================================
# Zákazníci
# =========================================================================


def test_seznam_zakazniku_popis_a_hodnoty(client, admin, zakaznik):
    """Jan Novák má jednu doručenou objednávku za 5 189 Kč; testovací účet
    žádnou. V seznamu musí být všichni tři + žádná citlivá pole."""
    r = client.get("/api/admin/customers", headers=admin["hlicky"])
    assert r.status_code == 200
    data = r.json()
    assert data["total"] == 3
    by_email = {c["email"]: c for c in data["items"]}
    jan = by_email["jan@example.com"]
    assert jan["jmeno"] == "Jan" and jan["pocet_objednavek"] == 1
    assert jan["hodnota_nestornovanych"] == 5189.0
    assert jan["ma_uctet"] is False and jan["ucet_aktivni"] is None
    assert by_email["zakaznik@test.example"]["pocet_objednavek"] == 0
    assert by_email["zakaznik@test.example"]["ma_uctet"] is True
    assert by_email["admin@test.example"]["ucet_aktivni"] is True
    assert "heslo" not in r.text and "hash" not in r.text


def test_seznam_zakazniku_strankovani(client, admin, zakaznik):
    r = client.get("/api/admin/customers?page_size=2", headers=admin["hlicky"])
    data = r.json()
    assert data["total"] == 3 and data["pages"] == 2
    assert len(data["items"]) == 2
    r = client.get("/api/admin/customers?page=2&page_size=2", headers=admin["hlicky"])
    assert len(r.json()["items"]) == 1


def test_hledani_zakazniku(client, admin, zakaznik):
    """q hledá jméno, příjmení i e-mail – diakritika se v LIKE počítá,
    proto 'novák' najde jen Nováka (Adminová na hrubé 'nov' by též seděla)."""
    r = client.get("/api/admin/customers?q=novák", headers=admin["hlicky"])
    assert r.json()["total"] == 1
    assert r.json()["items"][0]["email"] == "jan@example.com"
    r = client.get("/api/admin/customers?q=zakaznik@test", headers=admin["hlicky"])
    assert r.json()["total"] == 1
    r = client.get("/api/admin/customers?q=nicnenachazim", headers=admin["hlicky"])
    assert r.json()["total"] == 0
    # jméno administrátora – najde jen jeho účet
    r = client.get("/api/admin/customers?q=ada", headers=admin["hlicky"])
    assert [c["email"] for c in r.json()["items"]] == ["admin@test.example"]


def test_razeni_zakazniku(client, admin, zakaznik):
    r = client.get("/api/admin/customers?sort=obrat_desc", headers=admin["hlicky"])
    assert r.json()["items"][0]["email"] == "jan@example.com"
    r = client.get("/api/admin/customers?sort=jmeno_asc", headers=admin["hlicky"])
    assert r.json()["items"][0]["jmeno"] == "Ada"  # A < J < T


def test_detail_zakaznika(client, admin):
    r = client.get("/api/admin/customers/1", headers=admin["hlicky"])
    assert r.status_code == 200
    data = r.json()
    assert data["zakaznik"]["jmeno"] == "Jan"
    assert data["zakaznik"]["telefon"] == "+420 601 123 001"
    assert len(data["objednavky"]) == 1
    assert data["objednavky"][0]["objednavka_id"] == 1
    assert data["objednavky"][0]["celkova_cena"] == 5189.0
    assert data["objednavky"][0]["pocet_polozek"] == 2  # kusy z polozek (1+1)
    r = client.get("/api/admin/customers/999", headers=admin["hlicky"])
    assert r.status_code == 404


def test_upprava_kontaktu(client, admin):
    """Upravit lze jen jméno, příjmení a telefon – e-mail zůstává."""
    r = client.patch(
        "/api/admin/customers/1",
        json={"telefon": "+420 777 000 000", "jmeno": "Jindy"},
        headers=admin["hlicky"],
    )
    assert r.status_code == 200
    z = r.json()["zakaznik"]
    assert z["telefon"] == "+420 777 000 000"
    assert z["jmeno"] == "Jindy"
    assert z["email"] == "jan@example.com"
    assert z["pocet_objednavek"] == 1  # historie zůstává
    r = client.patch("/api/admin/customers/999", json={"jmeno": "Nikdo"}, headers=admin["hlicky"])
    assert r.status_code == 404


def test_upprava_neni_co_menit_a_role_neni_povolena(client, admin):
    r = client.patch("/api/admin/customers/1", json={}, headers=admin["hlicky"])
    assert r.status_code == 400
    # role ani aktivace – pole neexistují, přísný vstup je zamítnut
    r = client.patch("/api/admin/customers/1", json={"role": "admin"}, headers=admin["hlicky"])
    assert r.status_code == 422
    r = client.patch("/api/admin/customers/1", json={"email": "x@y.cz"}, headers=admin["hlicky"])
    assert r.status_code == 422


def test_deaktivace_zakaznika_zneplatni_token(client, admin, zakaznik):
    """Vydaný JWT nesmí po deaktivaci fungovat – ověření účtu probíhá
    v databázi při každém požadavku, token je jen vizitka."""
    assert client.get("/api/auth/me", headers=zakaznik["hlicky"]).status_code == 200
    r = client.post(
        f"/api/admin/customers/{zakaznik['zakaznik_id']}/deactivate",
        headers=admin["hlicky"],
    )
    assert r.status_code == 200
    assert r.json()["zakaznik"]["aktivni"] is False
    assert r.json()["zakaznik"]["ucet_aktivni"] is False
    assert client.get("/api/auth/me", headers=zakaznik["hlicky"]).status_code == 401
    assert client.get("/api/cart", headers=zakaznik["hlicky"]).status_code == 401
    assert client.get("/api/orders", headers=zakaznik["hlicky"]).status_code == 401

    r = client.post(
        f"/api/admin/customers/{zakaznik['zakaznik_id']}/activate",
        headers=admin["hlicky"],
    )
    assert r.status_code == 200
    assert r.json()["zakaznik"]["ucet_aktivni"] is True
    from tests.conftest import _TEST_HESLO

    assert client.get("/api/auth/me", headers=zakaznik["hlicky"]).status_code == 401
    login = client.post("/api/auth/login", json={"email": zakaznik["email"], "heslo": _TEST_HESLO})
    assert login.status_code == 200
    assert client.get("/api/auth/me", headers=zakaznik["hlicky"]).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer " + login.json()["token"]}).status_code == 200


def test_vlastni_ucet_admin_deaktivovat_nemuze(client, admin):
    """Ani sebevědomý administrátor si nemůže vypnout vlastní účet –
    jinak by se administrace mohla sama znemožnit."""
    r = client.post(
        f"/api/admin/customers/{admin['zakaznik_id']}/deactivate",
        headers=admin["hlicky"],
    )
    assert r.status_code == 409
    assert "vlastn" in r.json()["detail"].lower()


def test_druhy_admin_deaktivace_zneplatni_jeho_token(client, admin, session):
    """Druhý administrátor jde vypnout, dokud existuje jiný aktivní –
    jeho token pak okamžitě přestane platit a ani po aktivaci znovu neplatí."""
    session.add_all(
        [
            Zakaznik(
                zakaznik_id=91, jmeno="Druhy", prijmeni="Admin",
                email="druhy.admin@test.example", aktivni=1,
            ),
            Uzivatel(
                uzivatel_id=91, zakaznik_id=91, email="druhy.admin@test.example",
                heslo_hash=hash_heslo(TEST_HESLO), role=UzivatelRole.admin, aktivni=1,
            ),
        ]
    )
    session.commit()
    r = client.post(
        "/api/auth/login", json={"email": "druhy.admin@test.example", "heslo": TEST_HESLO}
    )
    assert r.status_code == 200
    h2 = {"Authorization": f"Bearer {r.json()['token']}"}
    assert client.get("/api/auth/me", headers=h2).status_code == 200

    r = client.post("/api/admin/customers/91/deactivate", headers=admin["hlicky"])
    assert r.status_code == 200
    assert r.json()["zakaznik"]["ucet_aktivni"] is False
    assert client.get("/api/auth/me", headers=h2).status_code == 401
    assert client.get("/api/admin/orders", headers=h2).status_code == 401

    r = client.post("/api/admin/customers/91/activate", headers=admin["hlicky"])
    assert r.status_code == 200
    assert client.get("/api/auth/me", headers=h2).status_code == 401


# =========================================================================
# Objednávky – hledání, období, řazení, detail, koncové stavy
# =========================================================================


def test_objednavky_hledani(client, admin):
    r = client.get("/api/admin/orders?q=1", headers=admin["hlicky"])
    assert r.json()["total"] == 1
    assert r.json()["items"][0]["objednavka_id"] == 1
    r = client.get("/api/admin/orders?q=novák", headers=admin["hlicky"])
    assert r.json()["total"] == 1
    r = client.get("/api/admin/orders?q=jan@example.com", headers=admin["hlicky"])
    assert r.json()["total"] == 1
    r = client.get("/api/admin/orders?q=42", headers=admin["hlicky"])
    assert r.json()["total"] == 0


def test_objednavky_datumove_okno(client, admin):
    r = client.get("/api/admin/orders?od=2026-11-01&do=2026-11-30", headers=admin["hlicky"])
    assert r.json()["total"] == 1
    r = client.get("/api/admin/orders?od=2026-12-01", headers=admin["hlicky"])
    assert r.json()["total"] == 0
    r = client.get("/api/admin/orders?od=2026-12-05&do=2026-12-01", headers=admin["hlicky"])
    assert r.status_code == 400  # špatné okno – neplatné parametry


def test_objednavky_filtr_stavu_a_razeni(client, admin):
    r = client.get("/api/admin/orders?stav=dorucena", headers=admin["hlicky"])
    assert r.json()["total"] == 1
    r = client.get("/api/admin/orders?stav=nova", headers=admin["hlicky"])
    assert r.json()["total"] == 0
    r = client.get("/api/admin/orders?sort=cena_desc", headers=admin["hlicky"])
    assert r.json()["items"][0]["objednavka_id"] == 1
    r = client.get("/api/admin/orders?sort=vytvoreno_desc", headers=admin["hlicky"])
    assert r.status_code == 200


def test_admin_detail_obsahuje_zakaznika_zakaznicke_ne(client, admin, zakaznik):
    """Administrátor vidí k objednávce i identifikaci zákazníka; běžný
    zákazník ve svém detailě žádný objekt zakaznik nikdy nedostane."""
    r = client.get("/api/admin/orders/1", headers=admin["hlicky"])
    assert r.status_code == 200
    assert r.json()["zakaznik"]["jmeno"] == "Jan"
    assert r.json()["zakaznik"]["email"] == "jan@example.com"
    assert r.json()["zakaznik"]["aktivni"] is True
    assert "heslo" not in r.text

    pridat_do_kosiku(client, zakaznik["hlicky"], 1, 1)
    o = checkout(client, zakaznik["hlicky"])
    assert o.status_code == 201
    r = client.get(f"/api/orders/{o.json()['objednavka_id']}", headers=zakaznik["hlicky"])
    assert r.status_code == 200
    assert "zakaznik" not in r.json()  # jen zakaznik_id – nikdy celý objekt


def test_koncovy_stav_neni_prechod(client, admin):
    """Doručená objednávka je konec – žádný přechod ven, ani zpět na
    'zaplacena'. A neznámý stav zamítneme už na vstupu."""
    for stav in ("nova", "zaplacena", "stornovana"):
        r = client.patch(
            "/api/admin/orders/1/status", json={"stav": stav}, headers=admin["hlicky"]
        )
        assert r.status_code == 409, (stav, r.text)
        assert "změnu stavu" in r.json()["detail"]
    r = client.patch(
        "/api/admin/orders/1/status", json={"stav": "neexistujici"}, headers=admin["hlicky"]
    )
    assert r.status_code == 422


# =========================================================================
# Storno – exactly-once návrat zásob + stav platby
# =========================================================================


def test_storno_vrati_zasob_jednou(client, admin, zakaznik):
    """Zakoupení se strhne ze zásoby, storno vrátí exactly-once; druhý
    pokus o storno zamítne koncový stav – zboží se podruhé nevrátí."""
    pridat_do_kosiku(client, zakaznik["hlicky"], 1, 2)
    o = checkout(client, zakaznik["hlicky"])
    assert o.status_code == 201
    oid = o.json()["objednavka_id"]
    assert o.json()["celkova_cena"] == 2 * 3190 + 109
    detail = client.get("/api/admin/products/1", headers=admin["hlicky"]).json()
    assert detail["skladem"] == 16  # 18 − 2 (prodej zapsán do ledgeru)

    r = client.patch(
        f"/api/admin/orders/{oid}/status",
        json={"stav": "stornovana", "poznamka": "vrácení zboží"},
        headers=admin["hlicky"],
    )
    assert r.status_code == 200
    assert r.json()["platba"]["stav"] == "odmitnuta"  # čekající platba končí
    assert r.json()["zakaznik"]["zakaznik_id"] == zakaznik["zakaznik_id"]
    detail = client.get("/api/admin/products/1", headers=admin["hlicky"]).json()
    assert detail["skladem"] == 18
    typove = [p for p in detail["posledni_pohyby"] if p["typ"] == "vraceni"]
    assert len(typove) == 1 and typove[0]["zmena"] == 2
    assert typove[0]["objednavka_id"] == oid

    # opakované storno – koncový stav, žádný druhý pohyb
    r = client.patch(
        f"/api/admin/orders/{oid}/status", json={"stav": "stornovana"}, headers=admin["hlicky"]
    )
    assert r.status_code == 409
    detail = client.get("/api/admin/products/1", headers=admin["hlicky"]).json()
    assert detail["skladem"] == 18
    assert len([p for p in detail["posledni_pohyby"] if p["typ"] == "vraceni"]) == 1


def test_storno_zaplacene_dava_vracena(client, admin, zakaznik):
    """Při stornu po označení platby za zaplacenou končí platba jako
    vrácená – evidence tak odpovídá vráceným penězům."""
    pridat_do_kosiku(client, zakaznik["hlicky"], 2, 1)
    oid = checkout(client, zakaznik["hlicky"]).json()["objednavka_id"]
    r = client.patch(
        f"/api/admin/orders/{oid}/status", json={"stav": "zaplacena"}, headers=admin["hlicky"]
    )
    assert r.status_code == 200
    assert r.json()["platba"]["stav"] == "zaplacena"
    assert r.json()["zakaznik"]["email"] == zakaznik["email"]
    assert r.json()["platba"]["datum_platby"] is not None
    data = client.get("/api/admin/prehled", headers=admin["hlicky"]).json()
    assert data["trzby_v_obdobi"] == data["denni_rada"][-1]["trzby"] == r.json()["platba"]["castka"]

    r = client.patch(
        f"/api/admin/orders/{oid}/status", json={"stav": "stornovana"}, headers=admin["hlicky"]
    )
    assert r.status_code == 200
    assert r.json()["platba"]["stav"] == "vracena"
    assert client.get("/api/admin/prehled", headers=admin["hlicky"]).json()["trzby_v_obdobi"] == 0
    detail = client.get("/api/admin/products/2", headers=admin["hlicky"]).json()
    assert detail["skladem"] == 7  # 7 − 1 + 1


# =========================================================================
# Produkty a sklad
# =========================================================================


def test_seznam_produktu_filtr_zasoby(client, admin):
    r = client.get("/api/admin/products", headers=admin["hlicky"])
    assert r.status_code == 200
    assert r.json()["total"] == 6
    r = client.get("/api/admin/products?zasoba=vyprodane", headers=admin["hlicky"])
    vyprodane = r.json()["items"]
    assert [p["parfem_id"] for p in vyprodane] == [4]
    # příznak vyprodáno musí u řádku sedět
    assert vyprodane[0]["vyprodano"] is True and vyprodane[0]["nizka_zasoba"] is False
    r = client.get("/api/admin/products?zasoba=nizka", headers=admin["hlicky"])
    assert r.json()["total"] == 0  # žádný produkt nemá 1–3 ks
    r = client.get("/api/admin/products?zasoba=skladem", headers=admin["hlicky"])
    assert r.json()["total"] == 5
    r = client.get("/api/admin/products?q=Sauvage", headers=admin["hlicky"])
    assert [p["parfem_id"] for p in r.json()["items"]] == [1]
    r = client.get("/api/admin/products?sort=sklad_asc", headers=admin["hlicky"])
    assert r.json()["items"][0]["parfem_id"] == 4
    r = client.get("/api/admin/products?znacka_id=1", headers=admin["hlicky"])
    assert r.json()["total"] == 2  # Dior: Sauvage + Bleu
    r = client.get("/api/admin/products?kategorie_id=1", headers=admin["hlicky"])
    assert r.json()["total"] == 3


def test_detail_produktu(client, admin):
    r = client.get("/api/admin/products/1", headers=admin["hlicky"])
    assert r.status_code == 200
    d = r.json()
    assert d["znacka"]["nazev"] == "Dior"
    assert d["kategorie_nazev"] == "Dřevité"
    assert d["urceni"] == "panska"
    assert d["skladem"] == 18
    assert d["cena"] == 3190.0
    assert d["nizka_zasoba"] is False and d["vyprodano"] is False
    assert d["posledni_pohyby"] == []
    r = client.get("/api/admin/products/999", headers=admin["hlicky"])
    assert r.status_code == 404


def test_novy_produkt_zapise_pocatecni_zasobu_do_ledgeru(client, admin):
    payload = {
        "nazev": "Nová vůně testovací",
        "znacka_id": 2,
        "kategorie_id": 1,
        "koncentrace": "EDT",
        "objem_ml": 75,
        "cena": 1490,
        "popis": "Syntetický produkt pro test.",
        "pocetni_zasoba": 5,
    }
    r = client.post("/api/admin/products", json=payload, headers=admin["hlicky"])
    assert r.status_code == 201, r.text
    d = r.json()
    assert d["skladem"] == 5
    assert d["nizka_zasoba"] is False and d["vyprodano"] is False
    assert d["urceni"] == "damska"  # kategorie 1 je dámská
    pohyb = d["posledni_pohyby"][0]
    assert pohyb["typ"] == "prijem" and pohyb["zmena"] == 5 and pohyb["stav_po"] == 5
    assert "naskladn" in pohyb["poznamka"]
    assert pohyb["parfem_nazev"] == "Nová vůně testovací"
    assert pohyb["objednavka_id"] is None

    # bez počáteční zásoby – ledger žádný pohyb, produkt je vyprodaný
    payload2 = {**payload, "nazev": "Bez zásoby", "pocetni_zasoba": 0}
    r = client.post("/api/admin/products", json=payload2, headers=admin["hlicky"])
    assert r.status_code == 201
    assert r.json()["skladem"] == 0 and r.json()["vyprodano"] is True
    assert r.json()["posledni_pohyby"] == []


def test_novy_produkt_zamitne_neplatna_data(client, admin):
    zaklad = {
        "nazev": "Platny nazev",
        "znacka_id": 1,
        "kategorie_id": 1,
        "koncentrace": "EDP",
        "objem_ml": 50,
        "cena": 100,
        "pocetni_zasoba": 0,
    }
    for pole, hodnota in [
        ("cena", 0), ("cena", -5), ("objem_ml", 0), ("objem_ml", -1),
        ("nazev", "  "), ("koncentrace", "XY"), ("pocetni_zasoba", -1),
    ]:
        r = client.post(
            "/api/admin/products", json={**zaklad, pole: hodnota}, headers=admin["hlicky"]
        )
        assert r.status_code == 422, (pole, hodnota, r.text)
    r = client.post("/api/admin/products", json={**zaklad, "znacka_id": 999}, headers=admin["hlicky"])
    assert r.status_code == 404
    r = client.post("/api/admin/products", json={**zaklad, "kategorie_id": 999}, headers=admin["hlicky"])
    assert r.status_code == 404
    r = client.post("/api/admin/products", json={**zaklad, "skladem": 5}, headers=admin["hlicky"])
    assert r.status_code == 422  # neznámé pole – přísně zakázáno


def test_upprava_ceny_neovlivni_stare_objednavky(client, admin):
    """Změna aktuální ceny se projeví jen v nových nákupích – objednávka #1
    si musí navždy ponechat zmrazenou jednotkovou cenu."""
    r = client.patch("/api/admin/products/1", json={"cena": 2990}, headers=admin["hlicky"])
    assert r.status_code == 200
    assert r.json()["cena"] == 2990.0
    stara = client.get("/api/admin/orders/1", headers=admin["hlicky"]).json()
    polozka1 = next(p for p in stara["polozky"] if p["parfem_id"] == 1)
    assert polozka1["cena_za_kus"] == 3190.0


def test_upprava_produktu(client, admin):
    r = client.patch(
        "/api/admin/products/1",
        json={"nazev": "Sauvage Parfum", "popis": "Nový popis"},
        headers=admin["hlicky"],
    )
    assert r.status_code == 200
    assert r.json()["nazev"] == "Sauvage Parfum"
    assert r.json()["popis"] == "Nový popis"
    r = client.patch("/api/admin/products/1", json={}, headers=admin["hlicky"])
    assert r.status_code == 400
    r = client.patch("/api/admin/products/1", json={"skladem": 5}, headers=admin["hlicky"])
    assert r.status_code == 422  # zásoba se tudy měnit nesmí – jen ledger
    r = client.patch("/api/admin/products/1", json={"cena": 0}, headers=admin["hlicky"])
    assert r.status_code == 422
    r = client.patch("/api/admin/products/1", json={"znacka_id": 999}, headers=admin["hlicky"])
    assert r.status_code == 404
    r = client.patch("/api/admin/products/999", json={"cena": 100}, headers=admin["hlicky"])
    assert r.status_code == 404


def test_rucni_zmena_zasoby_s_duvodem(client, admin):
    """Ledger je jediná cesta ke změně zásoby – vždy s podpisem admina
    a důvodem; záporná zásoba ani strop sloupce nesmí projít."""
    r = client.post(
        "/api/admin/products/1/stock",
        json={"zmena": 10, "dovod": "naskladnění od dodavatele"},
        headers=admin["hlicky"],
    )
    assert r.status_code == 200
    d = r.json()
    assert d["skladem"] == 28
    pohyb = d["posledni_pohyby"][0]
    assert pohyb["typ"] == "prijem" and pohyb["zmena"] == 10 and pohyb["stav_po"] == 28
    assert pohyb["poznamka"] == "naskladnění od dodavatele"
    assert pohyb["uzivatel_email"] == "admin@test.example"

    # vyskladnění nad stav – 409 a nic se nesmí měnit
    r = client.post(
        "/api/admin/products/1/stock", json={"zmena": -30, "dovod": "vyskladneni"},
        headers=admin["hlicky"],
    )
    assert r.status_code == 409
    assert client.get("/api/admin/products/1", headers=admin["hlicky"]).json()["skladem"] == 28

    r = client.post(
        "/api/admin/products/1/stock", json={"zmena": -20, "dovod": "prodej mimo systém"},
        headers=admin["hlicky"],
    )
    assert r.status_code == 200
    assert r.json()["skladem"] == 8
    pohyb = r.json()["posledni_pohyby"][0]
    assert pohyb["typ"] == "korekce" and pohyb["zmena"] == -20 and pohyb["stav_po"] == 8

    # strop sloupce (MySQL SMALLINT UNSIGNED) – technická hranice 65 535
    r = client.post(
        "/api/admin/products/1/stock", json={"zmena": 70000, "dovod": "velka dodavka"},
        headers=admin["hlicky"],
    )
    assert r.status_code == 409
    assert client.get("/api/admin/products/1", headers=admin["hlicky"]).json()["skladem"] == 8

    for telo in [
        {"zmena": 0, "dovod": "testovaci duvod"},
        {"zmena": 5},
        {"zmena": 5, "dovod": "ab"},
        {"dovod": "testovaci duvod"},
    ]:
        r = client.post("/api/admin/products/1/stock", json=telo, headers=admin["hlicky"])
        assert r.status_code == 422, (telo, r.text)
    r = client.post(
        "/api/admin/products/1/stock",
        json={"zmena": 1, "dovod": "testovaci duvod"},
        headers={"Authorization": "Bearer spatny"},
    )
    assert r.status_code == 401


def test_prehled_pohbu(client, admin):
    client.post(
        "/api/admin/products/1/stock",
        json={"zmena": 3, "dovod": "důvod přehledu"},
        headers=admin["hlicky"],
    )
    r = client.get("/api/admin/stock/pohyby", headers=admin["hlicky"])
    assert r.status_code == 200
    assert r.json()["total"] == 1
    item = r.json()["items"][0]
    assert item["parfem_nazev"] == "Sauvage Eau de Parfum"
    assert item["znacka_nazev"] == "Dior"
    assert item["typ"] == "prijem"
    assert item["zmena"] == 3
    assert item["poznamka"] == "důvod přehledu"
    assert item["uzivatel_email"] == "admin@test.example"
    assert item["objednavka_id"] is None

    r = client.get("/api/admin/stock/pohyby?parfem_id=2", headers=admin["hlicky"])
    assert r.json()["total"] == 0
    r = client.get("/api/admin/stock/pohyby?typ=korekce", headers=admin["hlicky"])
    assert r.json()["total"] == 0


# =========================================================================
# Přehled (dashboard)
# =========================================================================


def test_prihlaska_karty_sediji_s_realitou(client, admin, zakaznik):
    """Vytvoříme objednávku (3 190 + 109 = 3 299 Kč) a ověříme, že karty
    počítají správně – včetně rozdílu mezi slibovanou hodnotou a
    skutečně zaplacenou tržbou."""
    pridat_do_kosiku(client, zakaznik["hlicky"], 1, 1)
    o = checkout(client, zakaznik["hlicky"])
    assert o.status_code == 201
    oid = o.json()["objednavka_id"]

    r = client.get("/api/admin/prehled", headers=admin["hlicky"])
    assert r.status_code == 200
    d = r.json()
    assert d["zakazniku_celkem"] == 3 and d["zakazniku_aktivnich"] == 3
    assert d["objednavek_celkem"] == 2  # školní #1 + nová
    assert d["objednavek_nova"] == 1
    assert d["objednavek_v_obdobi"] == 1  # nová vznikla dnes
    assert d["produktu_celkem"] == 6
    assert d["produktu_nizka_zasoba"] == 0
    assert d["produktu_vyprodanych"] == 1  # Bleu má 0 ks
    assert d["hodnota_nestornovanych"] == 5189.0 + 3299.0
    assert d["trzby_zaplacene"] == 5189.0  # druhá objednávka zatím nezaplacena
    assert [o_r["objednavka_id"] for o_r in d["posledni_objednavky"]] == [oid, 1]
    stavy = {s["stav"]: s for s in d["rozdeleni_stavu"]}
    assert set(stavy) == {"dorucena", "nova"}
    assert stavy["dorucena"]["pocet"] == 1 and stavy["dorucena"]["hodnota"] == 5189.0
    assert stavy["nova"]["pocet"] == 1 and stavy["nova"]["hodnota"] == 3299.0
    assert d["top_prodej"][0]["parfem_id"] == 1  # Sauvage má 2 kusy (1+1)
    assert d["top_prodej"][0]["kusy_prodej"] == 2
    assert d["top_prodej"][0]["znacka_nazev"] == "Dior"
    assert len(d["denni_rada"]) == 30
    assert d["denni_rada"][-1]["den"] == utc_now_naive().date().isoformat()
    assert d["denni_rada"][-1]["objednavek"] == 1
    assert d["denni_rada"][-1]["hodnota"] == 3299.0
    assert d["denni_rada"][0]["objednavek"] == 0  # před 29 dny nic nebylo
    assert d["obdobi_od"] < d["obdobi_do"]


def test_prihlaska_explicitni_obdobi(client, admin):
    """Explicitní listopadové okno obsahuje školní objednávku #1."""
    r = client.get("/api/admin/prehled?od=2026-11-01&do=2026-11-30", headers=admin["hlicky"])
    assert r.status_code == 200
    d = r.json()
    assert d["obdobi_od"] == "2026-11-01" and d["obdobi_do"] == "2026-11-30"
    assert d["objednavek_v_obdobi"] == 1
    assert d["hodnota_nestornovanych"] == 5189.0  # karta je vždy celoživotní
    assert len(d["denni_rada"]) == 30
    bod = next(b for b in d["denni_rada"] if b["den"] == "2026-11-02")
    assert bod == {"trzby": 5189.0, "den": "2026-11-02", "objednavek": 1, "hodnota": 5189.0}


def test_prihlaska_zamitne_spatne_obdobi(client, admin):
    """Počáteční datum po koncovém, i období delší než 92 dní – 400."""
    r = client.get("/api/admin/prehled?od=2026-12-10&do=2026-12-01", headers=admin["hlicky"])
    assert r.status_code == 400
    r = client.get("/api/admin/prehled?od=2026-01-01&do=2026-12-31", headers=admin["hlicky"])
    assert r.status_code == 400  # delší než strop
    # hrana: 91 dní projde (92 dní v poli), 92 dní zamítneme
    r = client.get("/api/admin/prehled?od=2026-01-01&do=2026-04-02", headers=admin["hlicky"])
    assert r.status_code == 200 and len(r.json()["denni_rada"]) == 92
    r = client.get("/api/admin/prehled?od=2026-01-01&do=2026-04-03", headers=admin["hlicky"])
    assert r.status_code == 400


@pytest.mark.parametrize("route,body", [
    ("customers/1", {"telefon": "------"}),
    ("customers/1", {"jmeno": None}), ("customers/1", {"prijmeni": " A "}),
    ("products/1", {"cena": None}), ("products/1", {"nazev": None}),
    ("products/1", {"znacka_id": None}), ("products/1", {"koncentrace": None}),
    ("products/1", {"objem_ml": 0.01}), ("products/1", {"cena": 0.001}),
])
def test_neplatne_upravy(client, admin, route, body):
    assert client.patch("/api/admin/" + route, json=body, headers=admin["hlicky"]).status_code == 422


def test_chyba_nevraci_vstup(client):
    r = client.post("/api/auth/login", json={"email": "bez-zavinace", "heslo": "x" * 130})
    assert r.status_code == 422
    assert "bez-zavinace" not in r.text and "xxx" not in r.text
    assert all("input" not in d and "loc" in d for d in r.json()["detail"])


def test_storno_pres_limit_je_atomicke(client, admin, zakaznik):
    pridat_do_kosiku(client, zakaznik["hlicky"], 1, 1)
    pridat_do_kosiku(client, zakaznik["hlicky"], 2, 1)
    oid = checkout(client, zakaznik["hlicky"]).json()["objednavka_id"]
    h = admin["hlicky"]
    r = client.post("/api/admin/products/2/stock", json={"zmena": 65529, "dovod": "Příjem"}, headers=h)
    assert r.status_code == 200
    r = client.patch(f"/api/admin/orders/{oid}/status", json={"stav": "stornovana"}, headers=h)
    assert r.status_code == 409
    assert client.get("/api/admin/products/1", headers=h).json()["skladem"] == 17
    assert client.get(f"/api/admin/orders/{oid}", headers=h).json()["stav"] == "nova"


@pytest.mark.parametrize("route", ["customers", "orders"])
def test_hledani_bez_osobnich_udaju_v_url(client, admin, route):
    from urllib.parse import quote

    url = "/api/admin/" + route
    h = {**admin["hlicky"], "X-Admin-Search": quote("Novák")}
    r = client.get(url, headers=h)
    assert r.status_code == 200 and r.json()["total"] == 1
    assert "no-store" in r.headers["cache-control"]
    assert client.get(url + "?q=Jan", headers=h).status_code == 422
    h["X-Admin-Search"] = "a" * 121
    assert client.get(url, headers=h).status_code == 422
