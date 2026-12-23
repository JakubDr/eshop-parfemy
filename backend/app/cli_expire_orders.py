"""Jednorázová kontrola rezervací. Bez --apply pouze vypíše počet."""
import argparse

from fastapi import HTTPException
from sqlalchemy import select

from .api.admin import zmen_stav
from .db import SessionLocal
from .models import MetodaPlatby, Objednavka, Platba, StavObjednavky, StavPlatby
from .schemas import StatusUpdateRequest
from .timeutil import utc_now_naive


def uvolnit(db, apply=False):
    ids = db.scalars(select(Objednavka.objednavka_id).join(Platba).where(
        Platba.metoda.in_((MetodaPlatby.platebni_karta, MetodaPlatby.bankovni_prevod)),
        Platba.stav.in_((StavPlatby.cekajici, StavPlatby.odmitnuta)),
        Objednavka.stav == StavObjednavky.nova,
        Objednavka.nakup["rezervace_do"].as_string() <= utc_now_naive().isoformat(),
    ).order_by(Objednavka.objednavka_id)).all()
    if not apply:
        return len(ids)
    pocet = 0
    for oid in ids:
        try:
            zmen_stav(db, oid, StatusUpdateRequest(stav=StavObjednavky.stornovana,
                       poznamka="Vypršela lhůta pro platbu."), None)
            pocet += 1
        except HTTPException as exc:
            db.rollback()
            if exc.status_code != 409:
                raise
            # Závod se změnou stavu je přípustný. Nezakrývat chyby skladu.
            if db.get(Objednavka, oid).stav == StavObjednavky.nova:
                raise
    return pocet


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    with SessionLocal() as db:
        print("Stornováno" if args.apply else "K ověření", uvolnit(db, args.apply))
