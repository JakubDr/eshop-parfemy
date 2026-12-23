"""Sdílené limity a transakční fronta včetně jednorázových žádostí."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql

revision = "0005_security"
down_revision = "0004_checkout"


def upgrade():
    op.create_table(
        "limit_pozadavku",
        sa.Column("klic", sa.String(64), primary_key=True),
        sa.Column("do", sa.DateTime(), nullable=False, index=True),
        sa.Column("pocet", sa.Integer(), nullable=False),
    )
    op.create_table(
        "email_udalost",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("druh", sa.String(40), nullable=False),
        sa.Column("rezim", sa.String(10), nullable=False),
        sa.Column("uzivatel_id", mysql.INTEGER(unsigned=True), index=True),
        sa.Column("spravce_id", mysql.INTEGER(unsigned=True)),
        sa.Column("objednavka_id", mysql.BIGINT(unsigned=True)),
        sa.Column("vytvoreno", sa.DateTime(), nullable=False),
        sa.Column("dalsi_pokus", sa.DateTime(), index=True),
        sa.Column("pokusy", sa.Integer(), nullable=False),
        sa.Column("doruceno", sa.DateTime()),
        sa.Column("otisk", sa.String(64), unique=True),
        sa.Column("zruseno", sa.DateTime()),
        sa.UniqueConstraint("objednavka_id", "druh", name="uq_email_objednavka_druh"),
    )


def downgrade():
    raise RuntimeError("Nemažte frontu a audit obnov. Obnovte ověřenou zálohu.")
