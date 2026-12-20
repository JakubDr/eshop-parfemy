"""baseline – devítitabulkové schéma z dumpu (db/initdb/01-eshop_parfemy.sql)

Revision ID: 0001_baseline
Revises:
Create Date: 2026-12-19

Tato revize NIC nedělá – jen reprezentuje bod, kde je databázi vytvořil
SQL dump. Po jeho natočení do prázdného volumu se oznáčí:
    alembic stamp 0001_baseline
a od té chvíle veškeré změny schématu vedou výhradně Alembicem.

Pozn.: `stamp` proti neexistující/neověřené databázi NIKDY neprováděj.
"""
from alembic import op  # noqa: F401  (konvence, zde se nepoužije)

revision = "0001_baseline"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    """No-op – tabulky už vytvořil SQL dump."""


def downgrade() -> None:
    """Vrátit se „pod baseline“ = smazat celou databázi.

    Záměrně to neděláme – smazání se provádí recreate Docker volumu +
    novým dumpem. Tím se předejde katastrofální `downgrade` na produkci.
    """
