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
need = {"parfem", "objednavka", "zakaznik", "znacka", "kategorie"}
chybejici = need - names
if chybejici:
    raise SystemExit(
        f"DB neobsahuje očekávané tabulky z dumpu: {sorted(chybejici)}. "
        "Nejdřív nahraj dump (initdb nebo samostatný import); baseline nesmíme stampovat na prázdnou DB."
    )
print("OK – tabulky z dumpu přítomny; alembic_version:", "alembic_version" in names)
PY

# =============================================================================
# KROK 2 – pokud tabulka alembic_version ještě nevznikla (DB vznikla dumpem a
# Alembic ji nezná), označíme současný stav jako baseline (0001) – bez DDL.
# Pokud už Alembic zná revizi (opakovaný běh), stamp preskočíme.
# =============================================================================
CURRENT="$(alembic current 2>/dev/null || true)"
if [ -z "$CURRENT" ]; then
    echo "alembic_version prázdná – stampuji baseline 0001_baseline"
    alembic stamp 0001_baseline
else
    echo "Alembic již zná revizi: ${CURRENT}"
fi

# =============================================================================
# KROK 3 – aplikuje zbývající revize (0002_users_cart, 0003_stock_history) na
# head. Pokud už je DB na head, je to no-op → celý skript je idempotentní.
# =============================================================================
alembic upgrade head
echo "Migrace dokončeny. Aktuální revize:"
alembic current
