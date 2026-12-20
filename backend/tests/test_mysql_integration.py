"""
Integrační testy nad SKUTEČNOU MySQL (např. MySQL uvnitř Docker Compose).

Spouští se jen když je nastavena proměnná TEST_MYSQL_URL, např.:
  TEST_MYSQL_URL="mysql+pymysql://eshop_app:<heslo>@127.0.0.1:3307/eshop_parfemy" pytest -m integration
Uvnitř kontejneru (`docker compose exec backend`):
  TEST_MYSQL_URL="mysql+pymysql://eshop_app:<heslo>@db:3306/eshop_parfemy" pytest -m integration
"""
import os

import pytest
from sqlalchemy import MetaData, Table, column, create_engine, func, select, table

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(
        os.environ.get("TEST_MYSQL_URL") is None,
        reason="vyžaduje MySQL – nastav TEST_MYSQL_URL (nebo běh uvnitř kontejneru)",
    ),
]

EXPECTED_COUNTS = {
    "zakaznik": 10,
    "parfem": 20,
    "znacka": 8,
    "kategorie": 6,
    "objednavka": 12,
    "polozka_objednavky": 24,
    "platba": 12,
    "dopravce": 4,
    "zpusob_dopravy": 6,
}


@pytest.fixture(scope="module")
def engine():
    eng = create_engine(os.environ["TEST_MYSQL_URL"], pool_pre_ping=True)
    yield eng
    eng.dispose()


def test_all_nine_tables_exist(engine):
    from sqlalchemy import inspect

    tables = set(inspect(engine).get_table_names())
    assert set(EXPECTED_COUNTS) <= tables, f"chybějí: {set(EXPECTED_COUNTS) - tables}"


@pytest.mark.parametrize("table_name,expected", sorted(EXPECTED_COUNTS.items()))
def test_row_counts(engine, table_name, expected):
    """Původní školní data musí být v DB kompletní – počet řádků podle auditu."""
    # Holý název tabulky do `select_from()` nesmí – SQLAlchemy 2.0 z něj dělá
    # textový SQL výraz a odmítne ho (`ArgumentError: Textual SQL expression
    # 'dopravce' should be explicitly declared as text('dopravce')`). Tabulku
    # proto reflektujeme z dané DB (`autoload_with`); dotaz pak sedí na každy
    # dialekt vcetne MySQL 8.4 s presnym backtickovym citovanim jmen.
    with engine.connect() as conn:
        tabulka = Table(table_name, MetaData(), autoload_with=conn)
        count = conn.execute(select(func.count()).select_from(tabulka)).scalar()
    assert count == expected, f"tabulka {table_name}: očekáváno {expected}, skutečně {count}"


def test_join_parfem_znacka_kategorie(engine):
    """Každý parfém musí mít dohledatelnou značku i kategorii (INNER JOIN)."""
    parfem_t = table("parfem", column("parfem_id"), column("znacka_id"), column("kategorie_id"))
    znacka_t = table("znacka", column("znacka_id"))
    kat_t = table("kategorie", column("kategorie_id"))
    joined = (
        select(parfem_t.c.parfem_id)
        .select_from(parfem_t)
        .join(znacka_t, parfem_t.c.znacka_id == znacka_t.c.znacka_id)
        .join(kat_t, parfem_t.c.kategorie_id == kat_t.c.kategorie_id)
        .subquery()
    )
    with engine.connect() as conn:
        count = conn.execute(select(func.count()).select_from(joined)).scalar()
    assert count == EXPECTED_COUNTS["parfem"]


def test_order_totals_match_items_plus_doprava(engine):
    """`celkova_cena` = Σ položky po slevě + cena dopravy – ověření auditu přímo na datech."""
    obj = table("objednavka", column("objednavka_id"), column("celkova_cena"), column("doprava_id"))
    pol = table(
        "polozka_objednavky",
        column("objednavka_id"),
        column("pocet"),
        column("cena_za_kus"),
        column("sleva_procent"),
    )
    zd = table("zpusob_dopravy", column("doprava_id"), column("cena"))
    stmt = (
        select(
            obj.c.objednavka_id,
            obj.c.celkova_cena,
            func.sum(
                pol.c.pocet
                * pol.c.cena_za_kus
                * (1 - pol.c.sleva_procent / 100)
            ).label("polozky"),
            zd.c.cena,
        )
        .select_from(obj)
        .outerjoin(pol, obj.c.objednavka_id == pol.c.objednavka_id)
        .join(zd, obj.c.doprava_id == zd.c.doprava_id)
        .group_by(obj.c.objednavka_id, obj.c.celkova_cena, zd.c.cena)
    )
    with engine.connect() as conn:
        for objednavka_id, celkem, polozky, doprava in conn.execute(stmt):
            assert abs(float(celkem) - (float(polozky) + float(doprava))) < 0.01, (
                f"objednávka {objednavka_id} nesedí: {celkem} vs {polozky}+{doprava}"
            )
