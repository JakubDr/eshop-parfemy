from datetime import timedelta
from uuid import uuid4

from sqlalchemy import select

from app.cli_maintenance import udrzba
from app.models import EmailUdalost, KosikHosta, LimitPozadavku, Objednavka, Platba, Zakaznik
from app.outbox import OBNOVA, PLATNOST
from app.timeutil import utc_now_naive


def test_udrzba_jen_proslych_udaju(session):
    now = utc_now_naive()
    stare = now - PLATNOST - timedelta(minutes=1)
    for cas in (stare, now + timedelta(hours=1)):
        session.add(LimitPozadavku(klic=uuid4().hex, do=cas, pocet=1))
        session.add(KosikHosta(otisk=uuid4().hex, obsah={"1": 1}, platnost=cas))
    for druh, cas in [(OBNOVA, stare), (OBNOVA, now), ("zmena-hesla", stare)]:
        session.add(EmailUdalost(id=uuid4().hex, druh=druh, rezim="test",
                                vytvoreno=cas, dalsi_pokus=now, otisk=uuid4().hex))
    session.commit()
    pocty = {"limit_pozadavku": 1, "kosik_hosta": 1, "email_udalost": 1}
    assert udrzba(session) == pocty
    assert udrzba(session, True) == pocty
    assert not any(udrzba(session, True).values())
    assert session.scalars(select(LimitPozadavku)).one().do > now
    assert session.scalars(select(KosikHosta)).one().platnost > now
    zpravy = session.scalars(select(EmailUdalost)).all()
    assert len(zpravy) == 3
    for z in zpravy:
        if z.druh == OBNOVA and z.vytvoreno == stare:
            assert z.zruseno and not z.otisk and not z.dalsi_pokus
        else:
            assert not z.zruseno and z.otisk and z.dalsi_pokus
    for model in (Objednavka, Platba, Zakaznik):
        assert session.scalar(select(model)) is not None
