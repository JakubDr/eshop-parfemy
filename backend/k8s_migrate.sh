#!/bin/sh
# =============================================================================
# KROK 1 – ověří, že v DB skutečně jsou tabulky ze školního dumpu. Pokud DB
# obsahuje jen prázdné schéma (dump se nenahrál – např. initdb nebehl na
# nečekaně předvyplněném PVC), NEstampujeme baseline a tvrdě selžeme.
# =============================================================================
set -eu

python - <<'PY'
from sqlalchemy import create_engine, inspect
from app.config import get_settings

engine = create_engine(get_settings().sqlalchemy_url)
names = set(inspect(engine).get_table_names())
need = {"parfem", "objednavka", "zakaznik", "znacka", "kategorie",
        "platba", "polozka_objednavky", "dopravce", "zpusob_dopravy"}
chybejici = need - names
if chybejici:
    raise SystemExit(
        f"DB neobsahuje očekávané tabulky z dumpu: {sorted(chybejici)}. "
        "Nejdřív nahraj dump (initdb nebo samostatný import); baseline nesmíme stampovat na prázdnou DB."
    )
if "alembic_version" not in names and names != need:
    raise SystemExit("Neznámé schéma bez revize. Zkontrolujte DDL, baseline nelze označit.")
if "alembic_version" in names:
    with engine.connect() as conn:
        if not conn.exec_driver_sql("SELECT version_num FROM alembic_version").first():
            raise SystemExit("Prázdná revize. Zkontrolujte DDL a zálohu.")
print("OK – tabulky z dumpu přítomny; alembic_version:", "alembic_version" in names)
PY

# =============================================================================
# KROK 2 – pokud tabulka alembic_version ještě nevznikla (DB vznikla dumpem a
# Alembic ji nezná), označíme současný stav jako baseline (0001) – bez DDL.
# Pokud už Alembic zná revizi (opakovaný běh), stamp preskočíme.
# =============================================================================
CURRENT="$(alembic current)"
if [ -z "$CURRENT" ]; then
    echo "alembic_version prázdná – stampuji baseline 0001_baseline"
    alembic stamp 0001_baseline
else
    echo "Alembic již zná revizi: ${CURRENT}"
fi

# =============================================================================
# KROK 3 – aplikuje zbývající revize až po 0005_security na
# head. Pokud už je DB na head, je to no-op → celý skript je idempotentní.
# =============================================================================
alembic upgrade head
echo "Migrace dokončeny. Aktuální revize:"
alembic current
