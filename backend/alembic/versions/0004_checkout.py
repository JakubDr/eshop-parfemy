"""Anonymní košíky a neměnné údaje při nákupu."""
from alembic import op
import sqlalchemy as sa

revision = "0004_checkout"
down_revision = "0003_stock_history"


def upgrade():
    op.create_table(
        "kosik_hosta",
        sa.Column("otisk", sa.String(64), primary_key=True),
        sa.Column("obsah", sa.JSON(), nullable=False),
        sa.Column("platnost", sa.DateTime(), nullable=False, index=True),
    )
    op.add_column("objednavka", sa.Column("nakup", sa.JSON(), nullable=True))


def downgrade():
    raise RuntimeError("Návrat aplikace ponechává schéma 0004 včetně údajů objednávek.")
