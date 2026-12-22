"""
Autentizace – registrace, přihlášení, profil, ochrana tokenem.

SQLite náhrada zde ověří: logiku routin, validace Pydantic, Argon2id
hash+verify, JWT vydání/ověření, role a HTTP kódy. Co SQLite NEOVĚŘÍŘÍ:
UNIQUE index na e-mail pod reálným zatížením (závod dva registračních
requestů současně) – to až integrační test na MySQL.
"""
import jwt

from app.config import get_settings
from app.security import token_vytvorit

from conftest import registrovat


def test_registrace_vytvori_zakaznika_a_prihlasi(client):
    r = registrovat(client, "nova@test.example")
    assert r.status_code == 201, r.text
    data = r.json()
    assert data["user"]["role"] == "zakaznik"
    assert data["user"]["email"] == "nova@test.example"
    assert "token" in data and len(data["token"]) > 20
    # hash hesla nesmí nikdy uniknout ven
    assert "heslo" not in data["user"] and "heslo_hash" not in data["user"]


def test_token_plati_pro_me(client):
    r = registrovat(client, "me@test.example")
    headers = {"Authorization": f"Bearer {r.json()['token']}"}
    r2 = client.get("/api/auth/me", headers=headers)
    assert r2.status_code == 200
    assert r2.json()["email"] == "me@test.example"


def test_registrace_ignoruje_vstup_role(client):
    """I kdyz klient posle `role: admin`, musime dostat zakaznika – role
    NENÍ součástí schématu vstupu."""
    r = client.post(
        "/api/auth/register",
        json={
            "jmeno": "Snad",
            "prijmeni": "Podvodny",
            "email": "snad@test.example",
            "heslo": "SkvelaHeslo123",
            "role": "admin",
        },
    )
    assert r.status_code == 201
    assert r.json()["user"]["role"] == "zakaznik"


def test_me_bez_tokenu_je_401(client):
    assert client.get("/api/auth/me").status_code == 401


def test_me_se_zmenenym_tokenem_je_401(client):
    r = registrovat(client, "tampered@test.example")
    token = r.json()["token"]
    bad = token[:-2] + ("ab" if not token.endswith("ab") else "cd")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {bad}"}).status_code == 401


def test_me_s_cizim_podpisem_je_401(client):
    # token podepsaný cizím klíčem – musime zahodit
    cizi_token = jwt.encode({"sub": "1", "role": "admin"}, "uplne_cizi_klic_1234567890_abcdef", algorithm="HS256")
    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {cizi_token}"})
    assert r.status_code == 401


def test_me_s_expired_tokenem_je_401(client, monkeypatch):
    """Vygenerujeme token s expirací v minulosti – API ji musí zamítnout."""
    r = registrovat(client, "expired@test.example")
    uid = r.json()["user"]["uzivatel_id"]
    monkeypatch.setattr(get_settings(), "jwt_expire_minutes", -5)
    expired = token_vytvorit(uid, "zakaznik", "")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401


def test_login_spravne_heslo(client):
    registrovat(client, "login@test.example")
    r = client.post("/api/auth/login", json={"email": "login@test.example", "heslo": "TestovaciHeslo123"})
    assert r.status_code == 200
    assert r.json()["user"]["role"] == "zakaznik"


def test_login_spatne_heslo_je_401(client):
    registrovat(client, "spatne@test.example")
    r = client.post("/api/auth/login", json={"email": "spatne@test.example", "heslo": "ChybnaHeslo123"})
    assert r.status_code == 401
    # odpověď nesmí prozradit, zda existuje e-mail
    assert r.json()["detail"] == "Nesprávný e-mail nebo heslo."


def test_login_neexistujici_email_je_stejna_chyba(client):
    """Stejná formulace jako u špatného hesla – žádný user enumeration."""
    r = client.post("/api/auth/login", json={"email": "nikdo@test.example", "heslo": "TestovaciHeslo123"})
    assert r.status_code == 401
    assert r.json()["detail"] == "Nesprávný e-mail nebo heslo."


def test_login_deaktivovaneho_uctu_je_403(client, session):
    from app.models import Uzivatel

    registrovat(client, "disabled@test.example")
    ucet = session.query(Uzivatel).filter_by(email="disabled@test.example").one()
    ucet.aktivni = 0
    session.commit()
    r = client.post("/api/auth/login", json={"email": "disabled@test.example", "heslo": "TestovaciHeslo123"})
    assert r.status_code == 403


def test_duplicitni_email_je_409(client):
    registrovat(client, "duplicita@test.example")
    r = registrovat(client, "duplicita@test.example")
    assert r.status_code == 409


def test_email_se_normalizuje_na_mala_pisma(client):
    """Velká písmena v e-mailu se slíčí – registrace pak nesmí projít jako 'nový' účet."""
    r = registrovat(client, "Normalizace@TEST.Example")
    assert r.status_code == 201
    assert r.json()["user"]["email"] == "normalizace@test.example"
    r2 = registrovat(client, "normalizace@test.example")
    assert r2.status_code == 409


def test_pprilis_slabe_heslo_je_422(client):
    # krátké
    r = registrovat(client, "short@test.example", heslo="Heslo1")
    assert r.status_code == 422
    # bez cislic
    r2 = registrovat(client, "nocislice@test.example", heslo="SametovePismo")
    assert r2.status_code == 422


def test_neplatny_email_je_422(client):
    r = registrovat(client, "to-neni-email")
    assert r.status_code == 422
