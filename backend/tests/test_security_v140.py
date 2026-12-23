"""Pouze syntetické adresy, lokální doručení do paměti."""
import secrets
from datetime import timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select

from app.config import get_settings
from app.mail import zpracuj
from app.models import EmailUdalost, Parfem, Uzivatel, UzivatelRole
from app.outbox import OBNOVA, otisk, zarad
from app.timeutil import utc_now_naive
from conftest import _TEST_HESLO, checkout, pridat_do_kosiku

ZMENA = "/api/auth/password"
ZADOST = "/api/auth/forgot-password"
RESET = "/api/auth/reset-password"


@pytest.fixture
def posta(monkeypatch):
    monkeypatch.setattr(get_settings(), "mail_mode", "test")
    monkeypatch.setattr(get_settings(), "public_url", "http://127.0.0.1:5197")
    return []


def nove():
    hodnota = secrets.token_urlsafe(24) + "a1"
    return dict(nove=hodnota, potvrzeni=hodnota)


def vyber(session, posta):
    while zpracuj(session, posta):
        pass


def odkaz(posta):
    zprava = next(m for m in reversed(posta) if "Obnova" in m["Subject"])
    url = zprava.get_body(("plain",)).get_content().split("Nastavit nové heslo: ")[1].splitlines()[0]
    assert url.startswith("http://127.0.0.1:5197/nove-heslo#")
    assert url in zprava.get_body(("html",)).get_content()
    return url.split("#")[1]


@pytest.mark.parametrize("role", ["zakaznik", "admin"])
def test_zmena(client, session, zakaznik, admin, posta, role):
    user = admin if role == "admin" else zakaznik
    h = user["hlicky"]
    data = dict(nove(), soucasne=_TEST_HESLO)
    assert client.post(ZMENA, headers=h, json=dict(data, soucasne=secrets.token_hex())).status_code == 403
    assert client.post(ZMENA, headers=h, json=dict(data, potvrzeni=secrets.token_hex())).status_code == 422
    assert client.post(ZMENA, headers=h, json=dict(data, uzivatel_id=90)).status_code == 422
    assert client.post(ZMENA, headers=h, json=data).status_code == 204
    assert client.get("/api/auth/me", headers=h).status_code == 401
    login = dict(email=user["email"], heslo=_TEST_HESLO)
    assert client.post("/api/auth/login", json=login).status_code == 401
    assert client.post("/api/auth/login", json=dict(login, heslo=data["nove"])).status_code == 200
    assert client.get("/api/auth/me", headers=h).status_code == 401
    vyber(session, posta)
    assert len(posta) == 1 and "Změna" in posta[0]["Subject"]


def test_verejna_obnova(client, session, zakaznik, admin, posta):
    for email in (zakaznik["email"], "nikdo@example.com", admin["email"]):
        r = client.post(ZADOST, json=dict(email=email), headers={"Host": "cizi.example.com"})
        assert r.status_code == 202
        if email == zakaznik["email"]:
            odpoved = r.content
        assert r.content == odpoved
    vyber(session, posta)
    assert len(posta) == 1
    kod = odkaz(posta)
    data = dict(nove(), kod=kod)
    assert client.post(RESET, json=dict(data, kod=secrets.token_urlsafe(32))).status_code == 400
    assert client.post(RESET, json=data).status_code == 204
    assert client.post(RESET, json=data).status_code == 400
    assert client.get("/api/auth/me", headers=zakaznik["hlicky"]).status_code == 401
    assert client.post("/api/auth/login", json=dict(email=zakaznik["email"], heslo=data["nove"])).status_code == 200
    vyber(session, posta)
    assert len(posta) == 2


def test_lhuta_a_limit(client, session, zakaznik, posta):
    for _ in range(5):
        assert client.post(ZADOST, json=dict(email=zakaznik["email"])).status_code == 202
    vyber(session, posta)
    assert len(posta) == 3
    for row in session.scalars(select(EmailUdalost)):
        row.vytvoreno -= timedelta(minutes=31)
    session.commit()
    assert client.post(RESET, json=dict(nove(), kod=odkaz(posta))).status_code == 400
    for i in range(6):
        r = client.post(ZMENA, headers=zakaznik["hlicky"], json=dict(nove(), soucasne=secrets.token_hex()))
        assert r.status_code == (429 if i == 5 else 403)


def test_spravce(client, session, zakaznik, admin, druhy_zakaznik, posta):
    def cesta(user):
        return f"/api/admin/customers/{user['zakaznik_id']}/reset-password"

    h = admin["hlicky"]
    url = cesta(zakaznik)
    data = dict(soucasne=_TEST_HESLO, potvrzeno=True)
    assert client.post(url, headers=zakaznik["hlicky"], json=data).status_code == 403
    assert client.post(url, headers=h, json=dict(data, potvrzeno=False)).status_code == 422
    assert client.post(url, headers=h, json=dict(data, soucasne=secrets.token_hex())).status_code == 403
    session.get(Uzivatel, druhy_zakaznik["uzivatel_id"]).role = UzivatelRole.admin
    session.commit()
    assert client.post(cesta(druhy_zakaznik), headers=h, json=data).status_code == 409
    assert client.post(url, headers=h, json=data).status_code == 202
    event = session.scalar(select(EmailUdalost))
    assert event.spravce_id == admin["uzivatel_id"] and event.uzivatel_id == zakaznik["uzivatel_id"]
    vyber(session, posta)
    assert len(posta) == 1 and str(posta[0]["To"]) == zakaznik["email"]
    assert client.post(url.replace("reset-password", "deactivate"), headers=h).status_code == 200
    assert client.post(url, headers=h, json=data).status_code == 409
    assert client.post(url.replace("reset-password", "activate"), headers=h).status_code == 200
    assert client.post(RESET, json=dict(nove(), kod=odkaz(posta))).status_code == 400


def test_vypnuto(client, session, admin, zakaznik, monkeypatch):
    monkeypatch.setattr(get_settings(), "mail_mode", "disabled")
    assert client.get("/api/auth/recovery").json() == {"dostupna": False}
    r = client.post(ZADOST, json=dict(email=zakaznik["email"]))
    assert "neposílají" in r.json()["detail"]
    url = f"/api/admin/customers/{zakaznik['zakaznik_id']}/reset-password"
    assert client.post(url, headers=admin["hlicky"], json=dict(soucasne=_TEST_HESLO, potvrzeno=True)).status_code == 409
    assert not session.scalar(select(EmailUdalost))


@pytest.mark.parametrize("stav", ["odeslana", "stornovana"])
def test_objednavka_a_vypadek(client, session, posta, zakaznik, admin, monkeypatch, stav):
    monkeypatch.setattr(get_settings(), "demo_payments", True)
    vyber(session, posta)
    assert len(posta) == 1 and "účet" in posta.pop()["Subject"]
    h = zakaznik["hlicky"]
    pridat_do_kosiku(client, h, 1)
    klic = str(uuid4())
    r = checkout(client, h, klic=klic, poznamka="<i>Čaj</i> {{ nazev }}")
    assert r.status_code == 201
    assert checkout(client, h, klic=klic).status_code == 200
    oid = r.json()["objednavka_id"]
    url = f"/api/orders/{oid}/simulation"
    data = dict(vysledek="uspech", historie_id=r.json()["historie"][-1]["historie_id"])
    assert client.post(url, headers=h, json=data).status_code == 200
    assert client.post(url, headers=h, json=data).status_code == 409

    class Nedostupna:
        def append(self, msg):
            raise OSError()

    assert zpracuj(session, Nedostupna())
    udalost = session.scalar(select(EmailUdalost).where(EmailUdalost.pokusy == 1, EmailUdalost.doruceno.is_(None)))
    assert udalost.dalsi_pokus > utc_now_naive()
    assert session.get(Parfem, 1).skladem == 17
    udalost.dalsi_pokus = utc_now_naive()
    session.commit()
    url = f"/api/admin/orders/{oid}/status"
    for status in (200, 409):
        assert client.patch(url, headers=admin["hlicky"], json=dict(stav=stav)).status_code == status
    vyber(session, posta)
    assert len(posta) == 3 and len({m["Message-ID"] for m in posta}) == 3
    assert session.get(Parfem, 1).skladem == (17 if stav == "odeslana" else 18)
    assert all(m.is_multipart() and m.get_body(("plain",)) for m in posta)
    assert any("&lt;i&gt;Čaj&lt;/i&gt; {{ nazev }}" in m.get_body(("html",)).get_content() for m in posta)


def test_rollback(session, posta):
    zarad(session, OBNOVA, ucet=1)
    session.flush()
    session.rollback()
    assert not zpracuj(session, posta)


def test_zmena_rusi_i_cekajici_odkazy(client, session, zakaznik, posta, caplog):
    data = dict(email=zakaznik["email"])
    client.post(ZADOST, json=data)
    vyber(session, posta)
    kod = odkaz(posta)
    row = session.scalar(select(EmailUdalost))
    assert row.otisk == otisk(kod)
    client.post(ZADOST, json=data)
    zmena = dict(nove(), soucasne=_TEST_HESLO)
    assert client.post(ZMENA, headers=zakaznik["hlicky"], json=zmena).status_code == 204
    assert client.post(RESET, json=dict(nove(), kod=kod)).status_code == 400
    vyber(session, posta)
    assert len(posta) == 2 and "Změna" in posta[-1]["Subject"]
    assert all(r.otisk is None for r in session.scalars(select(EmailUdalost)))
    assert not any(v in caplog.text for v in (kod, otisk(kod), *zmena.values()))


def test_izolace_rezimu(session, posta, monkeypatch):
    s = get_settings()
    zarad(session, "potvrzeni-registrace", ucet=1)
    session.commit()
    monkeypatch.setattr(s, "mail_mode", "local")
    assert not zpracuj(session, posta)
    with pytest.raises(RuntimeError):
        zpracuj(session)
    for url in ("http://example.com", "http://localhost:90000", "http://localhost/cesta",
                "http://localhost@127.0.0.1", "http://localhost#odkaz"):
        monkeypatch.setattr(s, "public_url", url)
        with pytest.raises(RuntimeError):
            s.over_postu()
    monkeypatch.setattr(s, "mail_mode", "smtp")
    monkeypatch.setattr(s, "public_url", "http://localhost")
    with pytest.raises(RuntimeError):
        s.over_postu()


def test_cookie_za_tls_proxy(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "secure_cookies", True)
    r = client.post("/api/guest/cart/items", headers={"X-Velora": "1"},
                    json={"parfem_id": 1, "pocet": 1})
    assert r.status_code == 200
    flags = r.headers["set-cookie"].lower().split("; ")[1:]
    assert {"secure", "httponly", "samesite=strict", "path=/api/guest"} <= set(flags)
