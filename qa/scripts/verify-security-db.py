"""Lokální důkaz upgradu 1.3.0 → 0004 → 0005, vždy do nového schématu."""
import os
import re
import secrets
import subprocess
import sys
from pathlib import Path

import pymysql
from alembic import command
from alembic.config import Config

ROOT = Path(__file__).resolve().parents[2]
os.chdir(ROOT / "backend")
sys.path.insert(0, str(ROOT / "backend"))


def snapshot(conn, tabulky=None):
    data = {}
    with conn.cursor() as c:
        if tabulky is None:
            c.execute("SHOW TABLES")
            tabulky = [t for t, in c.fetchall() if t != "alembic_version"]
        for t in tabulky:
            if not re.fullmatch(r"[a-z_]+", t):
                raise ValueError("Neočekávaná tabulka")
            c.execute(f"SELECT * FROM `{t}` ORDER BY 1")
            data[t] = c.fetchall()
    return data


def main():
    db = subprocess.check_output(
        [sys.executable, str(ROOT / "qa/scripts/load-audit-db.py")], text=True
    ).strip()
    if not re.fullmatch(r"qa_v140_audit_[0-9a-f]{16}", db):
        raise SystemExit("Neplatný lokální cíl")
    os.environ.update(DB_HOST="127.0.0.1", DB_PORT="13306", DB_NAME=db,
                      DB_USER="root", DB_PASSWORD="", MAIL_MODE="disabled")
    from app.security import hash_heslo, overeni_hesla

    cfg = Config("alembic.ini")
    command.stamp(cfg, "0001_baseline")
    command.upgrade(cfg, "0003_stock_history")
    with pymysql.connect(host="127.0.0.1", port=13306, user="root", database=db,
                         autocommit=True) as conn:
        hodnota = secrets.token_urlsafe(32)
        with conn.cursor() as c:
            c.execute("INSERT INTO uzivatel(zakaznik_id,email,heslo_hash,role,aktivni,posledni_prihlaseni) "
                      "SELECT zakaznik_id,'audit@example.com',%s,'zakaznik',1,UTC_TIMESTAMP() "
                      "FROM zakaznik ORDER BY zakaznik_id LIMIT 1", (hash_heslo(hodnota),))
        puvodni = snapshot(conn)
        assert len(puvodni) == 14 and len(puvodni["uzivatel"]) == 1
        for rev in ("0004_checkout", "0005_security"):
            command.upgrade(cfg, rev)
            po = snapshot(conn)
            for t, radky in puvodni.items():
                if t == "objednavka" and rev == "0004_checkout":
                    assert tuple(r + (None,) for r in radky) == po[t]
                else:
                    assert radky == po[t]
            with conn.cursor() as c:
                c.execute("SELECT version_num FROM alembic_version")
                assert c.fetchone()[0] == rev
                c.execute("SELECT heslo_hash FROM uzivatel")
                assert overeni_hesla(c.fetchone()[0], hodnota)
            print(rev, "zachovano", sum(map(len, puvodni.values())), "radku,", len(puvodni), "tabulek")
            puvodni = po
        assert {"email_udalost", "limit_pozadavku", "kosik_hosta"} <= puvodni.keys()
    print(db)


if __name__ == "__main__":
    main()
