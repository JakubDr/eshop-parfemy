"""
Unit testy sdílené validace zákaznických a dodacích údajů (fáze 8A).

Hlídají pravidla z `app/validation.py` i jejich napojení do schémat
(`RegisterRequest`, `OrderCreateRequest`) – aby slíbené chování platilo
na backendu, ne jen na frontendu. Rozhodující je vždy backend.
"""
from __future__ import annotations

import uuid

import pytest
from pydantic import ValidationError

from app.schemas import OrderCreateRequest, RegisterRequest
from app.validation import (
    chyba_adresni_radek,
    chyba_jmeno,
    chyba_mesto,
    chyba_psc,
    chyba_telefon,
    normalizuj_psc_k_ulozeni,
)

HESLO = uuid.uuid4().hex + "a1"
KLIC = str(uuid.uuid4())


def test_psc_cz_plati_12345_i_123_45():
    """Formálně platné tvary – existence PSČ v rejstříku se neověřuje."""
    assert chyba_psc("12345", "CZ") is None
    assert chyba_psc("123 45", "CZ") is None
    assert chyba_psc(" 12345 ", "cz") is None


def test_psc_cz_zamita_chybne_variants():
    assert chyba_psc("1234", "CZ") is not None
    assert chyba_psc("123456", "CZ") is not None
    assert chyba_psc("12a45", "CZ") is not None
    assert chyba_psc("", "CZ") is not None


def test_psc_sk_ma_stejna_petimistna_pravidla():
    assert chyba_psc("123 45", "SK") is None
    assert chyba_psc("1234", "SK") is not None


def test_psc_jine_zemy_maji_obecne_pravidlo():
    """Nevkládáme cizím zemím český vzor – DE i GB mají vlastní délku."""
    assert chyba_psc("101 15", "DE") is None
    assert chyba_psc("SW1A1AA", "GB") is None
    assert chyba_psc("1", "DE") is not None
    assert chyba_psc("A" * 11, "DE") is not None


def test_psc_bez_zeme_nahlasne_zemi():
    assert chyba_psc("12345", "") is not None


def test_psc_ulozeni_pouziva_konvenci_xxx_xx():
    assert normalizuj_psc_k_ulozeni("12345", "CZ") == "123 45"
    assert normalizuj_psc_k_ulozeni("123 45", "sk") == "123 45"
    assert normalizuj_psc_k_ulozeni("10115", "DE") == "10115"


def test_telefon_projde_volitelny_i_bezne_rozpocty():
    assert chyba_telefon(None) is None
    assert chyba_telefon("") is None
    assert chyba_telefon("  ") is None
    assert chyba_telefon("+420 600 123 456") is None
    assert chyba_telefon("600123456") is None
    assert chyba_telefon("212 455 6677") is None  # zahraniční číslo nesmí být trestáno


def test_telefon_zamita_pismena_i_plus_uprostred():
    assert chyba_telefon("600 123 456 abc") is not None
    assert chyba_telefon("600+123456") is not None
    assert chyba_telefon("+42060012345") is not None  # chybějící číslice za předvolbou
    assert chyba_telefon("1234") is not None
    assert chyba_telefon("1234567890123456") is not None


def test_jmeno_povoli_diakritiku_pomlcku_i_apostrof():
    assert chyba_jmeno("Jan", "Jméno") is None
    assert chyba_jmeno("Nováková-Dědková", "Příjmení") is None
    assert chyba_jmeno("O'Brien", "Jméno") is None
    assert chyba_jmeno("  Jan   ", "Jméno") is None


def test_jmeno_zamita_cislice_a_samotnou_jednicku():
    assert chyba_jmeno("J", "Jméno") is not None
    assert chyba_jmeno("Jan1", "Jméno") is not None
    assert chyba_jmeno("123", "Jméno") is not None


def test_adresni_radek_povoli_obec_bez_ulice():
    assert chyba_adresni_radek("nám. Míru 125/7", "Ulice") is None
    assert chyba_adresni_radek("12A", "Ulice") is None
    assert chyba_adresni_radek("125", "Ulice") is None
    assert chyba_adresni_radek("", "Ulice") is not None


def test_mesto_musi_obsahovat_pismeno():
    assert chyba_mesto("Praha") is None
    assert chyba_mesto("Ostrava-Poruba") is None
    assert chyba_mesto("12345") is not None
    assert chyba_mesto("") is not None


def test_registrace_normalizuje_jmeno_a_zkontroluje_telefon():
    r = RegisterRequest(
        jmeno="  Jan   ",
        prijmeni="Novák-Dědková",
        email="Jan@example.com",
        heslo=HESLO,
        telefon="+420 600 123 456",
    )
    assert r.jmeno == "Jan"
    assert r.prijmeni == "Novák-Dědková"
    assert r.telefon == "+420 600 123 456"
    with pytest.raises(ValidationError):
        RegisterRequest(jmeno="Jan1", prijmeni="Novák", email="a@b.cz", heslo=HESLO)
    with pytest.raises(ValidationError):
        RegisterRequest(
            jmeno="Jan", prijmeni="Novák", email="a@b.cz", heslo=HESLO, telefon="600+123456"
        )


def test_objednavka_normalizuje_zemi_psc_i_ulici():
    req = OrderCreateRequest(
        dorucovaci_ulice="nám. Míru  125/7",
        dorucovaci_mesto="Praha",
        dorucovaci_zeme="cz",
        dorucovaci_psc="123 45",
        doprava_id=1,
        platba_metoda="dobirka",
        idempotency_klic=KLIC,
    )
    assert req.dorucovaci_zeme == "CZ"
    assert req.dorucovaci_psc == "123 45"
    assert req.dorucovaci_ulice == "nám. Míru 125/7"


def test_objednavka_ctyrmistne_psc_podle_zeme():
    zaklad = dict(
        dorucovaci_ulice="Vodičkova 1",
        dorucovaci_mesto="Praha",
        dorucovaci_psc="1234",
        doprava_id=1,
        platba_metoda="dobirka",
        idempotency_klic=KLIC,
    )
    with pytest.raises(ValidationError):
        OrderCreateRequest(**{**zaklad, "dorucovaci_zeme": "CZ"})
    with pytest.raises(ValidationError):
        OrderCreateRequest(**{**zaklad, "dorucovaci_zeme": "SK"})
    with pytest.raises(ValidationError):
        OrderCreateRequest(**{**zaklad, "dorucovaci_zeme": "DE"})
    req_at = OrderCreateRequest(**{**zaklad, "dorucovaci_zeme": "AT"})
    assert req_at.dorucovaci_psc == "1234"


def test_objednavka_zamita_mesto_bez_pismene():
    with pytest.raises(ValidationError):
        OrderCreateRequest(
            dorucovaci_ulice="Vodičkova 1",
            dorucovaci_mesto="12345",
            dorucovaci_zeme="CZ",
            dorucovaci_psc="12345",
            doprava_id=1,
            platba_metoda="dobirka",
            idempotency_klic=KLIC,
        )
