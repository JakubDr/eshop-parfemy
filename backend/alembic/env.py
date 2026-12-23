"""Alembic prostredi – jak se generuji a aplikuji migrace.

Dulezite: puvodni schema vznika SQL dumpem (db/initdb). Po jeho importu se
stav po kontrole oznaci pomoci `alembic stamp 0001_baseline` a od ted uz vsechny zmeny jdou jen
touto cestou (autogenerate + upgrade).

Provoz (uvnit backend kontejneru):
  alembic stamp 0001_baseline  # pouze cerstvy overeny dump
  alembic revision --autogenerate -m "popis"
  alembic upgrade head
"""
from __future__ import annotations

import sys
from logging.config import fileConfig
from pathlib import Path

from alembic import context
from sqlalchemy import engine_from_config, pool

# aby šlo importovat `app.*` (backend je tu kořen)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings  # noqa: E402
from app.db import Base  # noqa: E402
import app.models  # noqa: E402, F401 – registrovat modely pro autogenerate

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _url() -> str:
    """DSN sestaveny z env promennych – stejne jako aplikace, zadne heslo v soubore."""
    return get_settings().sqlalchemy_url


def run_migrations_offline() -> None:
    context.configure(
        url=_url(),
        target_metadata=target_metadata,
        literal=True,
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    # URL se NECLADA v alembic.ini (kvuli heslum) – sestavime ji az ted z env.
    config.set_main_option("sqlalchemy.url", _url().replace("%", "%%"))
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
