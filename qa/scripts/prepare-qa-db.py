"""Příprava izolované QA databáze `qa_v140_e2e` pro automatizované E2E testy (fáze 8C).

Režimy:
  --pripravit (výchozí)  vytvoří DB + schéma + syntetická data; pokud už naše
                       data existují, jen ověří a nic nepřepíše.
  --reset                DB NA NAŠI znacce smaže a vytvoří od nuly (cizí DB
                       stejneho jmena vzdy odmitne).
  --overit             jen overi host/port/DB a spocita klicove tabulky.

Bezpecnostni pojistky (AGENTS.md + zadani 8C):
  * provozuje se POUZE proti 127.0.0.1:13306 (lokalni izolovana instance);
  * jmeno cilove DB musi byt presne `qa_v140_e2e` (nebo `qa_v140_e2e_<prilona>`);
  * jina jmena – vcetne `eshop_parfemy`, `qa_v140` a predchozich QA DB – jsou
   přísně zamítnuta; skript je nikdy nepřepíše ani nesmaže;
  * heslo se nikdy nevypisuje; čte se z env `QA_MYSQL_ROOT_PASSWORD` nebo z
    korenoveho `.env` (MYSQL_ROOT_PASSWORD), vychozi je prazdne.

Skript je importovatelný bez vedlejších efektů – funkci `overeni_cile` využívá
i test `backend/tests/test_mysql_consistence_v140.py` (ověření, že skript
odmítne produkční cíle).
"""
from __future__ import annotations

import argparse
import os
import re
import sys
from decimal import Decimal
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "backend"))

import pymysql  # noqa: E402
from sqlalchemy import create_engine, func, select  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

import app.models as modely  # noqa: E402  – registrovat do Base.metadata
from app.db import Base  # noqa: E402
from app.models import (  # noqa: E402
    Dopravce,
    Kategorie,
    Koncentrace,
    Parfem,
    Urceni,
    ZpusobDopravy,
    Znacka,
)

TARGET_DB = "qa_v140_e2e"
POVOLENE_HOSTY = frozenset({"127.0.0.1", "localhost"})
POVOLNY_PORT = 13306
BLOKOVANE_DB = frozenset(
    {
        "eshop_parfemy",
        "eshop",
        "eshop_parfemy_prod",
        "qa_v140",
        "qa_v130",
        "qa_v120",
        "qa_v110",
        "qa_int",
        "qa_empty",
        "qa_conc",
        "qa_restore",
        "qa_restore2",
        "mysql",
        "information_schema",
        "performance_schema",
        "sys",
    }
)

# Znacka наших dat: pokud tato dvojice v cilove DB je, DB jsme vytvorili my.
_KONTROLA_PRODUKT = 20
_KONTROLA_NAZEV = "Syntetická vůně 20"


def overeni_cile(host: str, port: int, db: str) -> None:
    """Zamitne jakykoli pristup k cizi / production databazi.

    Raises ValueError s ceskou zpravou, pokud cil nesplňuje pravidla.
    """
    if host not in POVOLENE_HOSTY:
        raise ValueError(
            f"Zakázáno: cílový host {host!r} není lokální izolovaná instance "
            f"(povoleno jen {', '.join(sorted(POVOLENE_HOSTY))})."
        )
    if port != POVOLNY_PORT:
        raise ValueError(
            f"Zakázáno: cílový port {port} není povolen – testovat lze jen na "
            f"izolované lokální instanci {POVOLNY_PORT}."
        )
    if db in BLOKOVANE_DB:
        raise ValueError(
            f"Zakázáno: databáze {db!r} je chráněná (produkční nebo předchozí QA). "
            "Tuto skript nikdy nepřepíše ani nesmaže."
        )
    if not re.fullmatch(rf"{TARGET_DB}(_[a-z0-9_]+)?", db):
        raise ValueError(
            f"Zakázáno: název {db!r} neodpovídá pravidlu – povolen je jen "
            f"{TARGET_DB!r} (nebo {TARGET_DB}_<prilona>)."
        )


def nacti_root_heslo() -> str:
    """Heslo se NEVER nevypisuje; prazdne je platna varianta lokalni instance."""
    z_os = os.environ.get("QA_MYSQL_ROOT_PASSWORD")
    if z_os is not None:
        return z_os
    env_path = REPO / ".env"
    if env_path.is_file():
        for radek in env_path.read_text(encoding="utf-8").splitlines():
            if radek.startswith("MYSQL_ROOT_PASSWORD="):
                return radek.split("=", 1)[1].strip()
    return ""


def _pokus_pripojit(host: str, port: int, db: str | None, heslo: str):
    return pymysql.connect(
        host=host,
        port=port,
        user="root",
        password=heslo,
        database=db,
        connect_timeout=5,
        autocommit=True,
        charset="utf8mb4",
    )


def _pripojit_s_pristupy(host: str, port: int, db: str | None = None):
    """Postupne vyzkousi pristupy: env → prazdne heslo → korenovy .env.

    Prazdne heslo je primarni varianta lokalni prenositelne instance
    (127.0.0.1:13306); MYSQL_ROOT_PASSWORD z korenoveho .env patri ke slozene
    Compose MySQL a zde vetsinou neplati – proto az jako posledni pokus.
    """
    env_heslo = os.environ.get("QA_MYSQL_ROOT_PASSWORD")
    candidates: list[str] = []
    if env_heslo is not None:
        candidates.append(env_heslo)
    candidates.append("")
    from_env = nacti_root_heslo()
    if from_env:
        candidates.append(from_env)
    for heslo in candidates:
        try:
            return _pokus_pripojit(host, port, db, heslo)
        except pymysql.MySQLError:
            continue
    raise RuntimeError(f"Nepodarilo se prihlasit root na {host}:{port} – zkontrolujte instance.")


def _url(host: str, port: int, db: str) -> str:
    overeni_cile(host, port, db)
    # Ověří, že cíl je naše pravidla, i pro SQLAlchemy – připojení probíhá až
    # pri prvnim dotazu, takze chranime i cestu pres SQLAlchemy.
    overit_pristup(host, port, db)
    return f"mysql+pymysql://root@{host}:{port}/{db}?charset=utf8mb4"


def overit_pristup(host: str, port: int, db: str) -> None:
    """Pokud DB existuje, overi, ze ji skutečně vlastnime my (náš seed)."""
    with _pripojit_s_pristupy(host, port, db) as conn:
        with conn.cursor() as cur:
            try:
                cur.execute(
                    "SELECT COUNT(*) FROM parfem WHERE parfem_id = %s AND nazev = %s",
                    (_KONTROLA_PRODUKT, _KONTROLA_NAZEV),
                )
                if not cur.fetchone()[0]:
                    raise RuntimeError(
                        f"Databáze {db} neobsahuje naše značková data – zápis zamítnut."
                    )
            except pymysql.MySQLError as exc:
                if "parfem" in str(exc).lower() or "no such table" in str(exc).lower():
                    return  # prázdná DB – smí se naplnit
                raise


def pripojit(host: str, port: int, db: str | None = None):
    return _pripojit_s_pristupy(host, port, db)


def db_existuje(host: str, port: int, db: str) -> bool:
    with pripojit(host, port) as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name = %s",
                (db,),
            )
            return bool(cur.fetchone()[0])


def je_nase(host: str, port: int, db: str) -> bool:
    """DB obsahuje naše značková data (náš seed) => smí se s ní nakládat."""
    try:
        with pripojit(host, port, db) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT COUNT(*) FROM parfem WHERE parfem_id = %s AND nazev = %s",
                    (_KONTROLA_PRODUKT, _KONTROLA_NAZEV),
                )
                return bool(cur.fetchone()[0])
    except pymysql.MySQLError:
        return False


def smazat_db(host: str, port: int, db: str) -> None:
    overeni_cile(host, port, db)
    with pripojit(host, port) as conn:
        with conn.cursor() as cur:
            cur.execute(f"DROP DATABASE IF EXISTS `{db}`")


def vytvor_db(host: str, port: int, db: str) -> None:
    overeni_cile(host, port, db)
    with pripojit(host, port) as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"CREATE DATABASE `{db}` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
            )


def naplnit(host: str, port: int, db: str) -> None:
    """Vytvoří schéma z ORM modelů + syntetická data. Schéma aplikace se
    nemeni – jen se aplikuje stejny modelovy zaklad do cerstve QA databaze."""
    overeni_cile(host, port, db)
    eng = create_engine(_url(host, port, db), pool_pre_ping=True)
    Base.metadata.create_all(eng)
    Session = sessionmaker(bind=eng, expire_on_commit=False)
    sess = Session()

    # --- slovníky ---------------------------------------------------------
    sess.add_all(
        [
            Dopravce(dopravce_id=1, nazev="Syntetická pošta", web="https://priklad.invalid", aktivni=1),
            Dopravce(dopravce_id=2, nazev="Syntetický kurýr", web="https://priklad.invalid", aktivni=1),
            Znacka(znacka_id=1, nazev="Alka Vůně", zeme_puvodu="CZ", rok_zalozeni=2001, web="https://priklad.invalid"),
            Znacka(znacka_id=2, nazev="Beta Aroma", zeme_puvodu="FR", rok_zalozeni=2002, web="https://priklad.invalid"),
            Znacka(znacka_id=3, nazev="Gamma Parfém", zeme_puvodu="IT", rok_zalozeni=2003, web="https://priklad.invalid"),
            Kategorie(kategorie_id=1, nazev="Dámská syntetika", urceni=Urceni.damska, popis="Lehké syntetické vůně.", aktivni=1),
            Kategorie(kategorie_id=2, nazev="Pánská syntetika", urceni=Urceni.panska, popis="Syntetické vůně pro pány.", aktivni=1),
            Kategorie(kategorie_id=3, nazev="Syntetický unisex", urceni=Urceni.unisex, popis="Sdílená syrová data.", aktivni=1),
        ]
    )
    # --- zpusoby dopravy (ceny pro testy souctu) -------------------------
    sess.add_all(
        [
            ZpusobDopravy(doprava_id=1, dopravce_id=2, nazev="Kurýr na adresu", cena=Decimal("109.00"), odhad_dni=1, sledovani=1, dobirka=1),
            ZpusobDopravy(doprava_id=2, dopravce_id=2, nazev="Kurýr na balíkovnu", cena=Decimal("69.00"), odhad_dni=2, sledovani=0, dobirka=0),
            ZpusobDopravy(doprava_id=3, dopravce_id=1, nazev="Pošta do ruky", cena=Decimal("89.00"), odhad_dni=2, sledovani=1, dobirka=1),
            ZpusobDopravy(doprava_id=4, dopravce_id=1, nazev="Pošta na poštu", cena=Decimal("79.00"), odhad_dni=3, sledovani=0, dobirka=0),
            ZpusobDopravy(doprava_id=5, dopravce_id=1, nazev="Pošta balíkovna", cena=Decimal("99.00"), odhad_dni=4, sledovani=0, dobirka=1),
            ZpusobDopravy(doprava_id=7, dopravce_id=1, nazev="Z-BOX", cena=Decimal("79.00"), odhad_dni=2, sledovani=1, dobirka=0),
            ZpusobDopravy(doprava_id=8, dopravce_id=2, nazev="Balíkovna", cena=Decimal("79.00"), odhad_dni=2, sledovani=1, dobirka=1),
            ZpusobDopravy(doprava_id=6, dopravce_id=2, nazev="Osobní odběr", cena=Decimal("0.00"), odhad_dni=0, sledovani=0, dobirka=0),
        ]
    )
    # --- katalog 20 syntetickych parfemu ---------------------------------
    Koncentrace_koule = [Koncentrace.EDT, Koncentrace.EDP, Koncentrace.Parfum]
    for i in range(1, 21):
        if i == 20:
            skladem = 0
        elif i == 19:
            skladem = 1
        elif i == 18:
            skladem = 2
        elif i == 17:
            skladem = 3
        else:
            skladem = 10
        hodnoceni = None if i % 5 == 0 else Decimal(str(round(3.5 + (i % 10) * 0.15, 2)))
        parfem = Parfem(
            parfem_id=i,
            znacka_id=(i - 1) % 3 + 1,
            kategorie_id=(i - 1) % 3 + 1,
            nazev=f"Syntetická vůně {i:02d}",
            koncentrace=Koncentrace_koule[i % 3],
            objem_ml=Decimal([50, 100, 150][i % 3]),
            cena=Decimal(1000 + i * 137),
            skladem=skladem,
            hodnoceni=hodnoceni,
            popis="Syntetický popis pro testovací účely.",
        )
        sess.add(parfem)
    sess.commit()
    sess.close()
    eng.dispose()


def overit(host: str, port: int, db: str) -> int:
    overeni_cile(host, port, db)
    if not db_existuje(host, port, db):
        print(f"Chyba: databáze {db} na {host}:{port} neexistuje – spusť přípravu.")
        return 2
    eng = create_engine(_url(host, port, db), pool_pre_ping=True)
    sady = modely.Base.metadata.tables
    with eng.connect() as conn:
        for tabulka in (
            "parfem", "zpusob_dopravy", "dopravce", "znacka", "kategorie",
            "objednavka", "polozka_objednavky", "skladovy_pohyb", "kosik", "polozka_kosiku",
        ):
            pocet = conn.execute(select(func.count()).select_from(sady[tabulka])).scalar()
            print(f"  {tabulka}: {pocet}")
    eng.dispose()
    print(f"Ověřeno: {host}:{port}/{db} – izolovaná QA databáze.")
    return 0


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Příprava izolované QA databáze pro E2E testy VELORA.")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=POVOLNY_PORT)
    p.add_argument("--db", default=TARGET_DB)
    p.add_argument("--reset", action="store_true", help="smazat a znovu vytvořit naši QA DB")
    p.add_argument("--overit", action="store_true", help="jen overit spocitani tabulek")
    args = p.parse_args(argv)

    overeni_cile(args.host, args.port, args.db)

    if args.overit:
        return overit(args.host, args.port, args.db)

    if db_existuje(args.host, args.port, args.db):
        if args.reset:
            if not je_nase(args.host, args.port, args.db):
                print("Zamítnuto: cílová DB neobsahuje naše značková data – reset by smazal cizí data.")
                return 3
            smazat_db(args.host, args.port, args.db)
            print(f"Smazáno: {args.db}")
        else:
            if je_nase(args.host, args.port, args.db):
                print(f"DB {args.db} už obsahuje naše syntetická data – pokračuji (pro reset použij --reset).")
                return 0
            print("Zamítnuto: cizí DB stejného jména – skript se ji nedotkne.")
            return 3

    vytvor_db(args.host, args.port, args.db)
    naplnit(args.host, args.port, args.db)
    print(f"Vytvořeno: {args.host}:{args.port}/{args.db} – schéma + syntetická data.")
    return overit(args.host, args.port, args.db)


if __name__ == "__main__":
    sys.exit(main())
