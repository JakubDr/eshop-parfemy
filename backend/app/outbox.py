"""Zápis záměru je součástí transakce. Zprávu sestavuje až samostatný proces."""
import hashlib
from datetime import timedelta
from uuid import uuid4

from sqlalchemy import update
from sqlalchemy.orm import Session

from .config import get_settings
from .models import EmailUdalost
from .timeutil import utc_now_naive

OBNOVA = "obnova-hesla"
PLATNOST = timedelta(minutes=30)


def otisk(udaj: str) -> str:
    return hashlib.sha256(udaj.encode()).hexdigest()


def zarad(db: Session, druh: str, *, ucet=None, objednavka=None, spravce=None):
    rezim = get_settings().mail_mode
    if rezim == "disabled":
        return
    now = utc_now_naive().replace(microsecond=0)
    db.add(EmailUdalost(id=uuid4().hex, druh=druh, rezim=rezim, vytvoreno=now,
                        dalsi_pokus=now, uzivatel_id=ucet, objednavka_id=objednavka,
                        spravce_id=spravce))


def zrus_obnovy(db: Session, uid: int):
    """Volající drží zámek uživatele. Rušíme také dosud neodeslané žádosti."""
    db.execute(update(EmailUdalost).where(
        EmailUdalost.uzivatel_id == uid, EmailUdalost.druh == OBNOVA,
        EmailUdalost.zruseno.is_(None)
    ).values(otisk=None, dalsi_pokus=None, zruseno=utc_now_naive()))
