"""účtovní a košíkové tabulky + historická cena dopravy na objednávce

Revision ID: 0002_users_cart
Revises: 0001_baseline
Create Date: 2026-12-19

Přidává:
  uzivatel            – účet (Argon2id hash, role zakaznik/admin)
  kosik               – trvalý košík (1 ks na uživatele)
  polozka_kosiku      – položky košíku (UNIQUE kosík×parfém ⇒ jeden řádek na parfém)
  objednavka.cena_dopravy      – zmrazená cena dopravy při vytvoření objednávky
  objednavka.idempotency_klic  – ochrana proti duplicitnímu checkoutu

Pozn.: cílová DB je MySQL 8.4 – typy používají MySQL dialekty (UNSIGNED,
TINYINT, DATETIME s ON UPDATE). SQLite náhrada v unit testech používá přes
`with_variant` ekvivalenty v app/models.py, ne tuto migraci.
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

revision = "0002_users_cart"
down_revision = "0001_baseline"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "uzivatel",
        sa.Column("uzivatel_id", mysql.INTEGER(unsigned=True), autoincrement=True, nullable=False),
        sa.Column("zakaznik_id", mysql.INTEGER(unsigned=True), nullable=False),
        sa.Column("email", sa.String(length=120), nullable=False),
        sa.Column("heslo_hash", sa.String(length=255), nullable=False),
        sa.Column(
            "role",
            sa.Enum("zakaznik", "admin", name="uzivatel_role"),
            server_default=sa.text("'zakaznik'"),
            nullable=False,
        ),
        sa.Column("aktivni", mysql.TINYINT(), server_default=sa.text("1"), nullable=False),
        sa.Column(
            "vytvoreno",
            mysql.DATETIME(),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column("posledni_prihlaseni", mysql.DATETIME(), nullable=True),
        sa.ForeignKeyConstraint(
            ["zakaznik_id"],
            ["zakaznik.zakaznik_id"],
            name="fk_uzivatel_zakaznik",
            onupdate="CASCADE",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("uzivatel_id"),
        sa.UniqueConstraint("zakaznik_id", name="uq_uzivatel_zakaznik"),
        sa.UniqueConstraint("email", name="uq_uzivatel_email"),
    )

    op.create_table(
        "kosik",
        sa.Column("kosik_id", mysql.INTEGER(unsigned=True), autoincrement=True, nullable=False),
        sa.Column("uzivatel_id", mysql.INTEGER(unsigned=True), nullable=False),
        sa.Column(
            "posledni_zmena",
            mysql.DATETIME(),
            server_default=sa.text("CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["uzivatel_id"],
            ["uzivatel.uzivatel_id"],
            name="fk_kosik_uzivatel",
            onupdate="CASCADE",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("kosik_id"),
        sa.UniqueConstraint("uzivatel_id", name="uq_kosik_uzivatel"),
    )

    op.create_table(
        "polozka_kosiku",
        sa.Column(
            "polozka_kosiku_id", mysql.BIGINT(unsigned=True), autoincrement=True, nullable=False
        ),
        sa.Column("kosik_id", mysql.INTEGER(unsigned=True), nullable=False),
        sa.Column("parfem_id", mysql.INTEGER(unsigned=True), nullable=False),
        sa.Column("pocet", mysql.SMALLINT(unsigned=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["kosik_id"],
            ["kosik.kosik_id"],
            name="fk_polozka_kosiku_kosik",
            onupdate="CASCADE",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["parfem_id"],
            ["parfem.parfem_id"],
            name="fk_polozka_kosiku_parfem",
            onupdate="CASCADE",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("polozka_kosiku_id"),
        sa.UniqueConstraint("kosik_id", "parfem_id", name="uq_polozka_kosiku_kosik_parfem"),
    )

    op.add_column(
        "objednavka",
        sa.Column(
            "cena_dopravy",
            sa.Numeric(precision=10, scale=2),
            server_default=sa.text("0.00"),
            nullable=False,
        ),
    )
    op.add_column(
        "objednavka",
        sa.Column("idempotency_klic", sa.String(length=36), nullable=True),
    )
    op.create_unique_constraint(
        "uq_objednavka_idempotency", "objednavka", ["idempotency_klic"]
    )

    # Doplnění historické ceny dopravy U EXISTUJÍCÍCH objednávek z dumpu:
    # skutečnou „tehdejší“ cenu nelze znát – používáme aktuální ceník
    # způsobu dopravy, což je nejlepší dostupný odhad (zdokumentováno
    # v docs/migrations.md). Nové objednávky už si cenu mrazí samy.
    op.execute(
        "UPDATE objednavka o "
        "JOIN zpusob_dopravy z ON o.doprava_id = z.doprava_id "
        "SET o.cena_dopravy = z.cena"
    )


def downgrade() -> None:
    op.drop_constraint("uq_objednavka_idempotency", "objednavka", type_="unique")
    op.drop_column("objednavka", "idempotency_klic")
    op.drop_column("objednavka", "cena_dopravy")
    op.drop_table("polozka_kosiku")
    op.drop_table("kosik")
    op.drop_table("uzivatel")
    # ENUM typy (`uzivatel_role`) v MySQL při dropu tabulky formalně přetrvávají
    # – DROP TYPE v MySQL neexistuje; znovu je necháváme využitelné.

