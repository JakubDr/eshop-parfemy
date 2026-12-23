"""Údržba dočasných údajů. Bez --apply pouze agregované počty."""
import argparse

from sqlalchemy import delete, func, select, update

from .db import SessionLocal
from .models import EmailUdalost, KosikHosta, LimitPozadavku
from .outbox import OBNOVA, PLATNOST
from .timeutil import utc_now_naive


def udrzba(db, apply=False):
    now = utc_now_naive()
    vysledek = {}
    for model, podminka in (
        (LimitPozadavku, LimitPozadavku.do <= now),
        (KosikHosta, KosikHosta.platnost <= now),
        (EmailUdalost, (EmailUdalost.druh == OBNOVA)
         & (EmailUdalost.zruseno.is_(None)) & (EmailUdalost.vytvoreno <= now - PLATNOST)),
    ):
        if apply:
            # Podmínka je součástí zápisu, čítače mohou mezitím začít nové okno.
            stmt = (update(model).values(otisk=None, dalsi_pokus=None, zruseno=now)
                    if model is EmailUdalost else delete(model))
            pocet = db.execute(stmt.where(podminka)).rowcount
        else:
            pocet = db.scalar(select(func.count()).select_from(model).where(podminka))
        vysledek[model.__tablename__] = pocet
    if apply:
        db.commit()
    return vysledek


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    with SessionLocal() as db:
        print("Zpracováno" if args.apply else "K ověření", udrzba(db, args.apply))
