"""
Pripojeni k MySQL (SQLAlchemy 2.0, synchronni pristup – viz architecture.md).

Pozor: engine se pri importu jen *pripravi*, spojeni se otevre az pri prvnim
dotazu. Proto testy mohou prepsat zavislost `get_db` na SQLite nahradu a
import aplikace se nezhrouti ani pri bezici MySQL.
"""
from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings

settings = get_settings()

engine = create_engine(
    settings.sqlalchemy_url,
    pool_pre_ping=True,   # overi spojeni pred pouzitim (typicke pro dlouho bezici API)
    pool_recycle=280,     # MySQL si spojeni sám zabije po 8h – recycle driv, nez to stihne
    echo=False,
    hide_parameters=True,
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    """Zaklad vsech ORM modelu (viz app/models.py)."""


def get_db() -> Iterator[Session]:
    """FastAPI zavislost – jedna relace na pozadavek, vzdy uzavre."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
