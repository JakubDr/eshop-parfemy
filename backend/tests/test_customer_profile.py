import pytest

from app.models import Parfem
from conftest import checkout, pridat_do_kosiku

KONTAKT = {"jmeno": "  Anna   Marie ", "prijmeni": "O’Neil", "telefon": "+420 600 123 456"}
ME = "/api/auth/me"


def test_vlastni_profil_a_historie(client, zakaznik, druhy_zakaznik):
    h = zakaznik["hlicky"]
    cizi = druhy_zakaznik["hlicky"]
    pred = client.get(ME, headers=cizi).json()
    pridat_do_kosiku(client, h, 1)
    objednavka = checkout(client, h, dorucovaci_ulice="7", dorucovaci_psc="00-001",
                          dorucovaci_zeme="PL", dorucovaci_mesto="Warszawa").json()
    puvodni = client.get(ME, headers=h).json()
    r = client.patch(ME, headers=h, json=KONTAKT)
    assert r.status_code == 200
    assert r.json() == {**puvodni, **KONTAKT, "jmeno": "Anna Marie"}
    assert client.get(ME, headers=h).json() == r.json()
    assert client.get(ME, headers=cizi).json() == pred
    assert client.get(f"/api/orders/{objednavka['objednavka_id']}", headers=h).json() == objednavka
    assert client.patch(ME, headers=h, json={**KONTAKT, "telefon": " "}).json()["telefon"] is None


def test_profil_pristup(client, admin):
    assert client.patch(ME, json=KONTAKT).status_code == 401
    assert client.patch(ME, headers=admin["hlicky"], json=KONTAKT).status_code == 403


def test_profil_neprijme_cizi_pole_ani_chybne_typy(client, zakaznik):
    h = zakaznik["hlicky"]
    pred = client.get(ME, headers=h).json()
    for pole in ("uzivatel_id", "zakaznik_id", "role", "aktivni", "heslo", "heslo_hash", "email"):
        assert client.patch(ME, headers=h, json={**KONTAKT, pole: 2}).status_code == 422
    for pole, hodnota in (("jmeno", []), ("prijmeni", "123"), ("telefon", 123456),
                          ("telefon", "+4 20 12345"), ("telefon", "1" * 20 + "!")):
        r = client.patch(ME, headers=h, json={**KONTAKT, pole: hodnota})
        assert r.status_code == 422
        assert r.json()["detail"][0]["loc"][-1] == pole
    assert client.get(ME, headers=h).json() == pred


def test_opakovani_nakupu_pouzije_nove_ceny_a_zasobu(client, session, zakaznik):
    h = zakaznik["hlicky"]
    pridat_do_kosiku(client, h, 1)
    checkout(client, h)
    produkt = session.get(Parfem, 1)
    produkt.cena = 987
    produkt.skladem = 1
    session.commit()
    assert pridat_do_kosiku(client, h, 1).json()["celkem_cena"] == 987
    assert pridat_do_kosiku(client, h, 1).status_code == 409
    assert client.get("/api/cart", headers=h).json()["celkem_cena"] == 987


@pytest.mark.parametrize("data", [
    {"dorucovaci_psc": "１２３４５"}, {"dorucovaci_psc": 12345},
    {"dorucovaci_mesto": ["Brno"]}, {"dorucovaci_ulice": "A\x00B"},
])
def test_chybna_adresa_zachova_kosik(client, zakaznik, data):
    h = zakaznik["hlicky"]
    pridat_do_kosiku(client, h, 1)
    assert checkout(client, h, **data).status_code == 422
    assert len(client.get("/api/cart", headers=h).json()["polozky"]) == 1
