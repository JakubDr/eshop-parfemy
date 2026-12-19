"""skladový ledger a historie stavů objednávek

Revision ID: 0003_stock_history
Revises: 0002_users_cart
Create Date: 2026-12-19

Přidává:
  skladovy_pohyb       – průběžný ledger zásob (prodej/prijem/vraceni/korekce),
                         sloupec `parfem.skladem` se pak chová jako součet
                         pohybů + výchozí zásoby z dumpu
  historie_objednavky  – audit každého přechodu stavu objednávky (kdo/kdy/odkud kam)
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

revision = "0003_stock_history"
down_revision = "0002_users_cart"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "skladovy_pohyb",
        sa.Column("pohyb_id", mysql.BIGINT(unsigned=True), autoincrement=True, nullable=False),
        sa.Column("parfem_id", mysql.INTEGER(unsigned=True), nullable=False),
        sa.Column("objednavka_id", mysql.BIGINT(unsigned=True), nullable=True),
        sa.Column(
            "typ",
            sa.Enum("prodej", "prijem", "vraceni", "korekce", name="typ_pohybu"),
            nullable=False,
        ),
        sa.Column("zmena", sa.Integer(), nullable=False),
        sa.Column("stav_po", sa.Integer(), nullable=False),
        sa.Column("uzivatel_id", mysql.INTEGER(unsigned=True), nullable=True),
        sa.Column("poznamka", sa.String(length=255), nullable=True),
        sa.Column(
            "vytvoreno",
            mysql.DATETIME(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["parfem_id"],
            ["parfem.parfem_id"],
            name="fk_skladovy_pohyb_parfem",
            onupdate="CASCADE",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["objednavka_id"],
            ["objednavka.objednavka_id"],
            name="fk_skladovy_pohyb_objednavka",
            onupdate="CASCADE",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["uzivatel_id"],
            ["uzivatel.uzivatel_id"],
            name="fk_skladovy_pohyb_uzivatel",
            onupdate="CASCADE",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("pohyb_id"),
    )
    # index pro čtení historie konkrétního produktu od nejnovějšího pohybu
    op.create_index(
        "ix_skladovy_pohyb_parfem_vytvoreno",
        "skladovy_pohyb",
        ["parfem_id", "vytvoreno"],
    )

    op.create_table(
        "historie_objednavky",
        sa.Column("historie_id", mysql.BIGINT(unsigned=True), autoincrement=True, nullable=False),
        sa.Column("objednavka_id", mysql.BIGINT(unsigned=True), nullable=False),
        sa.Column(
            "stav_od",
            sa.Enum("nova", "zaplacena", "odeslana", "dorucena", "stornovana", name="stav_objednavky"),
            nullable=True,
        ),
        sa.Column(
            "stav_do",
            sa.Enum("nova", "zaplacena", "odeslana", "dorucena", "stornovana", name="stav_objednavky"),
            nullable=False,
        ),
        sa.Column("uzivatel_id", mysql.INTEGER(unsigned=True), nullable=True),
        sa.Column(
            "cas",
            mysql.DATETIME(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column("poznamka", sa.String(length=255), nullable=True),
        sa.ForeignKeyConstraint(
            ["objednavka_id"],
            ["objednavka.objednavka_id"],
            name="fk_historie_objednavky_objednavka",
            onupdate="CASCADE",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["uzivatel_id"],
            ["uzivatel.uzivatel_id"],
            name="fk_historie_objednavky_uzivatel",
            onupdate="CASCADE",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("historie_id"),
    )
    op.create_index(
        "ix_historie_objednavky_objednavka_cas",
        "historie_objednavky",
        ["objednavka_id", "cas"],
    )


def downgrade() -> None:
    op.drop_index("ix_historie_objednavky_objednavka_cas", table_name="historie_objednavky")
    op.drop_table("historie_objednavky")
    op.drop_index("ix_skladovy_pohyb_parfem_vytvoreno", table_name="skladovy_pohyb")
    op.drop_table("skladovy_pohyb")
