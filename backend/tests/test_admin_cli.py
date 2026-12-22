"""Bootstrap správce pouze proti dočasné SQLite a se simulovaným terminálem."""
import secrets

from sqlalchemy.orm import sessionmaker

from app import cli_create_admin as cli


def test_cli_odmitne_rouru(monkeypatch):
    monkeypatch.setattr(cli.sys.stdin, "isatty", lambda: False)
    assert cli.main() == 2


def test_cli_prvni_spravce(engine, client, monkeypatch, capsys):
    monkeypatch.setattr(cli, "SessionLocal", sessionmaker(bind=engine, expire_on_commit=False))
    monkeypatch.setattr(cli.sys.stdin, "isatty", lambda: True)
    email = "spravce@test.example"
    vstupy = iter([email, "První", "Správce"] * 2)
    monkeypatch.setattr(cli, "_ptej", lambda _: next(vstupy))
    heslo = secrets.token_urlsafe(24) + "a1"
    monkeypatch.setattr(cli.getpass, "getpass", lambda _: heslo)
    assert cli.main() == 0
    assert cli.main() == 1
    out, err = capsys.readouterr()
    assert heslo not in out + err and "argon2" not in out + err
    r = client.post("/api/auth/login", json={"email": email, "heslo": heslo})
    assert r.status_code == 200 and r.json()["user"]["role"] == "admin"
    h = {"Authorization": "Bearer " + r.json()["token"]}
    assert client.get("/api/admin/prehled", headers=h).status_code == 200
