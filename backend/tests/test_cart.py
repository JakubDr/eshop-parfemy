"""
Košík – přidávání, změna, mazání, izolace mezi uživateli, trvalost.

SQLite ověří logiku (ceny z DB, sčítání řádků, hlídání zásoby, HTTP kódy).
Co SQLite NEOVĚŘÍ: UNIQUE (kosik_id, parfem_id) pod skutečným souběhem –
na SQLite je UNIQUE též, ale race dvou concurrent requestů lze spolehlivě
ověřit až na MySQL (integrační test).
"""
from conftest import pridat_do_kosiku


def test_kosik_vyzaduje_prihlaseni(client):
    assert client.get("/api/cart").status_code == 401
    assert client.post("/api/cart/items", json={"parfem_id": 1, "pocet": 1}).status_code == 401
    assert client.patch("/api/cart/items/1", json={"pocet": 2}).status_code == 401
    assert client.delete("/api/cart/items/1").status_code == 401


def test_prazdny_kosik_vrati_nulu(client, zakaznik):
    r = client.get("/api/cart", headers=zakaznik["hlicky"])
    assert r.status_code == 200
    assert r.json() == {"polozky": [], "pocet_polozek": 0, "celkem_cena": 0.0, "celkem_s_dopravou": {}}


def test_pridani_polozky_se_vypocita_cena_z_db(client, zakaznik):
    r = pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=1, pocet=2)
    assert r.status_code == 200, r.text
    kosik = r.json()
    assert kosik["pocet_polozek"] == 2
    assert kosik["celkem_s_dopravou"] == {"1": 6489.0, "2": 6449.0}
    assert kosik["celkem_cena"] == 6380.0  # 2 x 3190,00 – cena z DB, ne z klienta
    polozka = kosik["polozky"][0]
    assert polozka["parfem_id"] == 1
    assert polozka["nazev"] == "Sauvage Eau de Parfum"
    assert polozka["znacka_nazev"] == "Dior"
    assert polozka["cena"] == 3190.0
    assert polozka["soucet"] == 6380.0
    assert polozka["skladem"] == 18


def test_stejny_parfem_se_secte_do_jednoho_radku(client, zakaznik):
    pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=1, pocet=2)
    r = pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=1, pocet=3)
    kosik = r.json()
    assert len(kosik["polozky"]) == 1, "jeden parfém ⇒ jeden řádek (UNIQUE kosík×parfém)"
    assert kosik["polozky"][0]["pocet"] == 5
    assert kosik["celkem_cena"] == 15950.0


def test_vice_parfemu_se_secita(client, zakaznik):
    pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=1, pocet=1)
    r = pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=2, pocet=2)
    kosik = r.json()
    assert kosik["pocet_polozek"] == 3
    assert kosik["celkem_cena"] == 3190.0 + 2 * 3690.0  # 10570.0


def test_pridani_pres_sklad_je_409(client, zakaznik):
    # parfém 4 má skladem 0 – nic se nesmí přidat
    r = pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=4, pocet=1)
    assert r.status_code == 409
    assert client.get("/api/cart", headers=zakaznik["hlicky"]).json()["polozky"] == []


def test_navszeni_pres_sklad_je_409(client, zakaznik):
    # parfém 2: skladem 7 – přidat 5 pak ještě 4 ⇒ celkem 11 > 7 ⇒ 409
    pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=2, pocet=5)
    r = pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=2, pocet=4)
    assert r.status_code == 409
    r2 = client.get("/api/cart", headers=zakaznik["hlicky"])
    assert r2.json()["polozky"][0]["pocet"] == 5, "zamítnutý přírůstek nesmí nic změnit"


def test_zmena_poctu_na_nastavenou_hodnotu(client, zakaznik):
    pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=1, pocet=1)
    r = client.patch("/api/cart/items/1", json={"pocet": 5}, headers=zakaznik["hlicky"])
    assert r.status_code == 200
    assert r.json()["polozky"][0]["pocet"] == 5
    assert r.json()["celkem_cena"] == 5 * 3190.0


def test_zmena_poctu_pres_sklad_je_409(client, zakaznik):
    pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=2, pocet=2)
    r = client.patch("/api/cart/items/2", json={"pocet": 8}, headers=zakaznik["hlicky"])
    assert r.status_code == 409


def test_zmena_poctu_neexistujici_polozky_je_404(client, zakaznik):
    assert client.patch("/api/cart/items/6", json={"pocet": 1}, headers=zakaznik["hlicky"]).status_code == 404
    # prázdný košík ⇒ patch na jakékoli id je take 404
    assert client.patch("/api/cart/items/1", json={"pocet": 1}, headers=zakaznik["hlicky"]).status_code == 404


def test_odstraneni_polozky(client, zakaznik):
    pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=3, pocet=1)
    r = client.delete("/api/cart/items/3", headers=zakaznik["hlicky"])
    assert r.status_code == 204
    assert client.get("/api/cart", headers=zakaznik["hlicky"]).json()["polozky"] == []


def test_odstraneni_neexistujici_polozky_je_404(client, zakaznik):
    assert client.delete("/api/cart/items/1", headers=zakaznik["hlicky"]).status_code == 404
    assert client.delete("/api/cart/items/999", headers=zakaznik["hlicky"]).status_code == 404


def test_pridani_neexistujiciho_parfemu_je_404(client, zakaznik):
    assert pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=999).status_code == 404


def test_neplatny_pocet_je_422(client, zakaznik):
    assert client.post("/api/cart/items", json={"parfem_id": 1, "pocet": 0}, headers=zakaznik["hlicky"]).status_code == 422
    assert client.post("/api/cart/items", json={"parfem_id": 1, "pocet": 101}, headers=zakaznik["hlicky"]).status_code == 422
    assert client.patch("/api/cart/items/1", json={"pocet": 0}, headers=zakaznik["hlicky"]).status_code == 422


def test_kosik_je_izolovany_mezi_uzivateli(client, zakaznik, druhy_zakaznik):
    pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=1, pocet=3)
    r = client.get("/api/cart", headers=druhy_zakaznik["hlicky"])
    assert r.json() == {"polozky": [], "pocet_polozek": 0, "celkem_cena": 0.0, "celkem_s_dopravou": {}}
    # druhý uživatel nesmí měnit cizí košík
    assert client.patch("/api/cart/items/1", json={"pocet": 1}, headers=druhy_zakaznik["hlicky"]).status_code == 404
    assert client.delete("/api/cart/items/1", headers=druhy_zakaznik["hlicky"]).status_code == 404


def test_kosik_preziva_opetovne_prihlaseni(client, zakaznik):
    """Košík je trvalý (DB), ne paměť prohlížeče – po odhlášení/přihlášení trvá."""
    pridat_do_kosiku(client, zakaznik["hlicky"], parfem_id=6, pocet=1)
    r = client.post("/api/auth/login", json={"email": zakaznik["email"], "heslo": "TestovaciHeslo123"})
    assert r.status_code == 200
    kosik = client.get("/api/cart", headers={"Authorization": f"Bearer {r.json()['token']}"}).json()
    assert kosik["pocet_polozek"] == 1
    assert kosik["polozky"][0]["parfem_id"] == 6
