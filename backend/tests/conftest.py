"""
Testovaci prostredí.

Logiku API testujeme na SQLite-nahrade (in-memory) – SQLAlchemy umí obě
databáze, takže kód routin běží beze změny. MySQL-specifické chování
(collation, UNSIGNED, chování driveru) ale na SQLite overit NEDEJDE – na to
slouží testy s markerem `integration`, které běží až uvnitř Dockeru.
"""
from datetime import date, datetime
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models import (
    Dopravce,
    Kategorie,
    Koncentrace,
    Objednavka,
    Parfem,
    Platba,
    PolozkaObjednavky,
    StavObjednavky,
    StavPlatby,
    Urceni,
    Zakaznik,
    ZpusobDopravy,
    Znacka,
)


@pytest.fixture()
def engine():
    """In-memory SQLite. StaticPool + jedné spojeni, aby se Tabulky neztratily."""
    eng = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(eng)
    return eng


@pytest.fixture()
def session(engine):
    TestSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    sess = TestSession()
    sess.add_all(
        [
            # --- slovníky ---
            Dopravce(dopravce_id=1, nazev="PPL", web="https://ppl.cz", aktivni=1),
            Znacka(znacka_id=1, nazev="Dior", zeme_puvodu="FR", rok_zalozeni=1946, web="https://dior.com"),
            Znacka(znacka_id=2, nazev="Chanel", zeme_puvodu="FR", rok_zalozeni=1910, web="https://chanel.com"),
            Znacka(znacka_id=3, nazev="Versace", zeme_puvodu="IT", rok_zalozeni=1978, web="https://versace.com"),
            Kategorie(kategorie_id=1, nazev="Květinové", urceni=Urceni.damska, popis="Jemné vůně.", aktivni=1),
            Kategorie(kategorie_id=2, nazev="Dřevité", urceni=Urceni.panska, popis="Tmavé tóny.", aktivni=1),
            Kategorie(kategorie_id=3, nazev="Citrusové", urceni=Urceni.unisex, popis=None, aktivni=1),
            ZpusobDopravy(doprava_id=1, dopravce_id=1, nazev="PPL – doručení na adresu", cena=Decimal("109.00"), odhad_dni=1, sledovani=1, dobirka=1),
            ZpusobDopravy(doprava_id=2, dopravce_id=1, nazev="Zásilkovna – výdejna", cena=Decimal("69.00"), odhad_dni=2, sledovani=0, dobirka=0),
            # --- katalog ---
            Parfem(parfem_id=1, znacka_id=1, kategorie_id=2, nazev="Sauvage Eau de Parfum", koncentrace=Koncentrace.EDP, objem_ml=Decimal("100.0"), cena=Decimal("3190.00"), skladem=18, hodnoceni=Decimal("4.80"), popis="Aromatická vůně."),
            Parfem(parfem_id=2, znacka_id=2, kategorie_id=1, nazev="Coco Mademoiselle", koncentrace=Koncentrace.EDP, objem_ml=Decimal("100.0"), cena=Decimal("3690.00"), skladem=7, hodnoceni=Decimal("4.75"), popis="Elegantní dámská vůně."),
            Parfem(parfem_id=3, znacka_id=3, kategorie_id=1, nazev="Bright Crystal", koncentrace=Koncentrace.EDT, objem_ml=Decimal("90.0"), cena=Decimal("1790.00"), skladem=13, hodnoceni=Decimal("4.45"), popis=None),
            Parfem(parfem_id=4, znacka_id=1, kategorie_id=3, nazev="Bleu de Chanel", koncentrace=Koncentrace.EDP, objem_ml=Decimal("100.0"), cena=Decimal("3490.00"), skladem=0, hodnoceni=None, popis=None),
            Parfem(parfem_id=5, znacka_id=2, kategorie_id=2, nazev="Uomo Born in Roma", koncentrace=Koncentrace.EDP, objem_ml=Decimal("100.0"), cena=Decimal("2990.00"), skladem=10, hodnoceni=Decimal("4.60"), popis=None),
            Parfem(parfem_id=6, znacka_id=3, kategorie_id=1, nazev="Fame", koncentrace=Koncentrace.EDP, objem_ml=Decimal("80.0"), cena=Decimal("2390.00"), skladem=9, hodnoceni=Decimal("4.40"), popis=None),
            # --- zákazník + objednávka (ověření FK a vztahů) ---
            Zakaznik(zakaznik_id=1, jmeno="Jan", prijmeni="Novák", email="jan@example.com", telefon="+420 601 123 001", datum_narozeni=date(1995, 3, 2), aktivni=1),
            Objednavka(objednavka_id=1, zakaznik_id=1, doprava_id=1, vytvoreno=datetime(2026, 11, 2, 10, 15), stav=StavObjednavky.dorucena, celkova_cena=Decimal("5189.00"), dorucovaci_ulice="U Lesa 18", dorucovaci_mesto="Olomouc", dorucovaci_psc="779 00", dorucovaci_zeme="CZ"),
            PolozkaObjednavky(polozka_id=1, objednavka_id=1, parfem_id=1, pocet=1, cena_za_kus=Decimal("3190.00"), sleva_procent=Decimal("0.00")),
            PolozkaObjednavky(polozka_id=2, objednavka_id=1, parfem_id=3, pocet=1, cena_za_kus=Decimal("1790.00"), sleva_procent=Decimal("10.00")),
            Platba(platba_id=1, objednavka_id=1, metoda="platebni_karta", castka=Decimal("5189.00"), stav=StavPlatby.zaplacena, datum_platby=datetime(2026, 11, 2, 10, 18), transakce="TX-1"),
        ]
    )
    sess.commit()
    yield sess
    sess.close()


@pytest.fixture()
def client(session):
    """TestClient s nahrazenou zavislostí get_db → SQLite session."""
    app.dependency_overrides[get_db] = lambda: session
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


# ============================================================================
# Fáze 2 – pomocníci pro účty, košík a objednávky
# ============================================================================

_TEST_HESLO = "TestovaciHeslo123"


def _hlicky(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def registrovat(client, email: str, heslo: str = _TEST_HESLO, jmeno: str = "Test", prijmeni: str = "Testovací"):
    """Registruje zákazníka přes API a vrátí (status, json)."""
    r = client.post(
        "/api/auth/register",
        json={
            "jmeno": jmeno,
            "prijmeni": prijmeni,
            "email": email,
            "heslo": heslo,
            "telefon": "+420 600 000 000",
        },
    )
    return r


@pytest.fixture()
def zakaznik(client):
    """Zaregistrovaný zákazník → {'token', 'hlicky', 'uzivatel_id', 'zakaznik_id', 'email'}."""
    r = registrovat(client, "zakaznik@test.example")
    assert r.status_code == 201, r.text
    data = r.json()
    return {
        "token": data["token"],
        "hlicky": _hlicky(data["token"]),
        "uzivatel_id": data["user"]["uzivatel_id"],
        "zakaznik_id": data["user"]["zakaznik_id"],
        "email": data["user"]["email"],
    }


@pytest.fixture()
def druhy_zakaznik(client):
    """Druhý zákazník pro testy izolace (cizí účet nesmí sahát na cizí data)."""
    r = registrovat(client, "druhy@test.example")
    assert r.status_code == 201, r.text
    data = r.json()
    return {
        "token": data["token"],
        "hlicky": _hlicky(data["token"]),
        "uzivatel_id": data["user"]["uzivatel_id"],
        "zakaznik_id": data["user"]["zakaznik_id"],
        "email": data["user"]["email"],
    }


@pytest.fixture()
def admin(client, session):
    """Administrátor VŽDY vytvořený přímo v DB (CLI cesta) – API na vytváření
    rolí žádný endpoint nemá. Vrací stejné klíče jako `zakaznik`."""
    from app.models import Uzivatel, UzivatelRole, Zakaznik
    from app.security import hash_heslo

    zakaznik_obj = Zakaznik(
        zakaznik_id=90,
        jmeno="Ada",
        prijmeni="Adminová",
        email="admin@test.example",
        telefon=None,
        aktivni=1,
    )
    ucet = Uzivatel(
        uzivatel_id=90,
        zakaznik_id=90,
        email="admin@test.example",
        heslo_hash=hash_heslo(_TEST_HESLO),
        role=UzivatelRole.admin,
        aktivni=1,
    )
    session.add_all([zakaznik_obj, ucet])
    session.commit()

    r = client.post(
        "/api/auth/login", json={"email": "admin@test.example", "heslo": _TEST_HESLO}
    )
    assert r.status_code == 200, r.text
    data = r.json()
    return {
        "token": data["token"],
        "hlicky": _hlicky(data["token"]),
        "uzivatel_id": data["user"]["uzivatel_id"],
        "zakaznik_id": data["user"]["zakaznik_id"],
        "email": data["user"]["email"],
    }


def checkout(client, hlicky, *, doprava_id=1, platba_metoda="platebni_karta", klic=None, **extra):
    """Odešle checkout s platným UUID idempotency klíčem (nebo zadaným)."""
    import uuid

    telo = {
        "dorucovaci_ulice": "Sladkovského 12",
        "dorucovaci_mesto": "Brno",
        "dorucovaci_psc": "602 00",
        "dorucovaci_zeme": "CZ",
        "doprava_id": doprava_id,
        "platba_metoda": platba_metoda,
        "idempotency_klic": klic or str(uuid.uuid4()),
    }
    telo.update(extra)
    return client.post("/api/orders", json=telo, headers=hlicky)


def pridat_do_kosiku(client, hlicky, parfem_id, pocet=1):
    return client.post("/api/cart/items", json={"parfem_id": parfem_id, "pocet": pocet}, headers=hlicky)

