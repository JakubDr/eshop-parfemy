"""Ověření počtu řádků přes reflektovanou `Table` – ale BEZ MySQL.

`test_mysql_integration.py` počítá řádky školního dumpu přesně stejným
vzorcem. Holý název tabulky ale SQLAlchemy 2.0 do `select_from()` nevpustí
(`ArgumentError: Textual SQL expression ... should be explicitly declared as
text(...)`), což v CI shodilo všech 9 parametrizovaných testů. Tenhle soubor
ověřuje opravený vzorec proti SQLite náhradě, která je součástí běžné sady,
takže zelené číslo potvrzuje opravu i bez Dockeru a hlídá návrat staré chyby.

Jména tabulek se nepřebírají odhadem – přebírají se z EXPECTED_COUNTS, jehož
devět jmen bylo ověřeno proti `db/initdb/01-eshop_parfemy.sql`.
"""
import pytest
from sqlalchemy import MetaData, Table, func, select
from sqlalchemy.exc import ArgumentError

from app.db import Base

from test_mysql_integration import EXPECTED_COUNTS

_MODELS_BY_TABLE = {
    mapper.class_.__tablename__: mapper.class_ for mapper in Base.registry.mappers
}


def test_hol_nazev_tabulky_do_select_from_se_odmita(engine):
    """Dokumentace příčiny chyby CI: holý string SQLAlchemy 2.0 odmitá, proto
    se musi reflektovat – kdyby SQLAlchemy jednou zacala string tolrovat,
    test to odhali jako prvni."""
    with pytest.raises(ArgumentError):
        select(func.count()).select_from("dopravce")


@pytest.mark.parametrize("table_name", sorted(EXPECTED_COUNTS))
def test_reflected_table_is_countable(engine, session, table_name):
    """Reflektovaná `Table` jde spočítat přes `select_from` a výsledek sedí
    s počtem radku pomoci ORM – tedy ze stejne DB jinou cestou."""
    model = _MODELS_BY_TABLE[table_name]
    with engine.connect() as conn:
        tabulka = Table(table_name, MetaData(), autoload_with=conn)
        assert len(tabulka.columns) > 0, f"{table_name} odhalena bez sloupcu"
        pocet = conn.execute(select(func.count()).select_from(tabulka)).scalar()
    assert isinstance(pocet, int)
    assert pocet == session.query(model).count(), (
        f"{table_name}: reflektovany dotaz {pocet} vs ORM {session.query(model).count()}"
    )
    assert pocet > 0, f"{table_name}: ve fixtures nic nema, test by nic nedokazoval"
