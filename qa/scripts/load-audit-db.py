"""Nacist skolni dump (db/initdb/01-eshop_parfemy.sql) do docasne auditni DB.

Auditni test test_mysql_integration.py ocekava DB s puvodnimi skolnimi daty
(10 zakazniku, 12 objednavek, ...). Sdilena DB qa_v140 je ale po predchozich
bezicich stavech poskozena (1 objednavka) a prepsat ji nesmim. Proto tento skript vytvori
docasnou DB `qa_v140_audit_<hex>`, nahraje do ni dump (bez CREATE DATABASE/USE),
overi pocty radku a vytiskne jeji nazev. Po testech se muze smazat pomoci --drop.

Guard: jen MySQL na 127.0.0.1:13306, jen nazvy DB odpovidajici vzorci
^qa_v140_audit_[0-9a-f]{16}$ (vytvoreni i smazani). Jine prostredi (produkce,
skola) je zamitnuto.
"""
from __future__ import annotations

import argparse
import re
import uuid

import pymysql

DUMP_PATH = r"C:\Users\x\AI-Work\JinyProjekt\eshop-app\db\initdb\01-eshop_parfemy.sql"
HOST, PORT = "127.0.0.1", 13306
AUDIT_RE = re.compile(r"^qa_v140_audit_[0-9a-f]{16}$")
PROTEGOVANE = {"eshop_parfemy", "qa_v140", "qa_int", "qa_v110", "qa_v120", "qa_v130",
               "qa_empty", "qa_conc", "qa_restore", "qa_restore2", "qa_v140_e2e"}


def overeni_cile(db_name: str) -> None:
    """Odmitne cokoliv krome nasi docasne auditni DB na lokalnim testovacim serveru."""
    if db_name in PROTEGOVANE:
        raise SystemExit(f"ZAKAZANO: chranena DB {db_name!r} se nesmi menit.")
    if not AUDIT_RE.match(db_name):
        raise SystemExit(f"ZAKAZANO: neocekavany nazev DB {db_name!r}.")


def rozdelit_stavby(text: str) -> list[str]:
    """Rozdelit mysqldump na samostatne prikazy – respektuje retezce,
    identifikatory mezi backticky a radkove i blokove komentare; prikazy
    ukoncene ';'.
    """
    vysledky, buf = [], []
    i, n = 0, len(text)
    while i < n:
        ch = text[i]
        if ch in ("'", '"', "`"):
            obalka = ch
            buf.append(ch)
            i += 1
            while i < n:
                if text[i] == "\\" and obalka != "`":
                    buf.append(text[i:i + 2])
                    i += 2
                    continue
                buf.append(text[i])
                if text[i] == obalka:
                    if obalka == "`" and i + 1 < n and text[i + 1] == obalka:
                        buf.append(text[i + 1])
                        i += 2
                        continue
                    break
                i += 1
            i += 1
            continue
        if (ch == "-" and text[i:i + 3] == "-- ") or ch == "#":
            while i < n and text[i] != "\n":
                i += 1
            continue
        if ch == "/" and text[i:i + 2] == "/*":
            if text[i:i + 3] == "/*!":
                # conditional comment – soucast prikazu (mysqldump locking)
                end = text.find("*/", i)
                if end == -1:
                    raise SystemExit("Neparovy blokovy komentaz /*!...")
                buf.append(text[i:end + 2])
                i = end + 2
                continue
            end = text.find("*/", i + 2)
            if end == -1:
                raise SystemExit("Neparovy blokovy komentaz /*...")
            i = end + 2
            continue
        buf.append(ch)
        if ch == ";":
            prikaz = "".join(buf).strip()
            if prikaz:
                vysledky.append(prikaz)
            buf = []
        i += 1
    zaver = "".join(buf).strip()
    if zaver:
        raise SystemExit(f"Text za poslednim ';': {zaver[:80]!r}")
    return vysledky


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--drop", help="Smazat existujici auditni DB (musi odpovidat nasimu vzorci).")
    args = ap.parse_args()

    if args.drop:
        overeni_cile(args.drop)
        conn = pymysql.connect(host=HOST, port=PORT, user="root", charset="utf8mb4")
        try:
            with conn.cursor() as cur:
                cur.execute(f"DROP DATABASE IF EXISTS `{args.drop}`")
            print(f"DROPPED {args.drop}")
        finally:
            conn.close()
        return

    with open(DUMP_PATH, encoding="utf-8") as f:
        text = f.read()
    prikazy = rozdelit_stavby(text)
    # odstranit radky CREATE DATABASE / USE – pracujeme vlastni DB
    prikazy = [p for p in prikazy if not re.match(r"^(CREATE DATABASE|USE\b)", p, re.I)]

    db_name = f"qa_v140_audit_{uuid.uuid4().hex[:16]}"
    overeni_cile(db_name)
    conn = pymysql.connect(host=HOST, port=PORT, user="root", charset="utf8mb4")
    try:
        with conn.cursor() as cur:
            cur.execute(f"CREATE DATABASE `{db_name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci")
            cur.execute(f"USE `{db_name}`")
            for prikaz in prikazy:
                cur.execute(prikaz)
            conn.commit()
            audit = {"zakaznik": 10, "parfem": 20, "znacka": 8, "kategorie": 6, "objednavka": 12,
                     "polozka_objednavky": 24, "platba": 12, "dopravce": 4, "zpusob_dopravy": 6}
            for tabulka, ocekavana in audit.items():
                cur.execute(f"SELECT COUNT(*) FROM `{tabulka}`")
                skutecna = cur.fetchone()[0]
                if skutecna != ocekavana:
                    raise SystemExit(f"AUDIT SELHANI: {tabulka} = {skutecna}, ocekavano {ocekavana}.")
        print(db_name)
    finally:
        conn.close()


if __name__ == "__main__":
    main()
