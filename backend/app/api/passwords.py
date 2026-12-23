"""Změna vlastního hesla a řízená obnova zákaznického účtu."""
import logging
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, EmailStr, Field, ValidationInfo, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..limits import klient, omez, povoleno
from ..models import EmailUdalost, Uzivatel, UzivatelRole, Zakaznik
from ..outbox import OBNOVA, PLATNOST, otisk, zarad, zrus_obnovy
from ..schemas import RegisterRequest
from ..security import get_current_admin, get_current_user, hash_heslo, overeni_hesla
from ..timeutil import utc_now_naive
from .admin_customers import _zamkni_ucty

router = APIRouter(tags=["Zabezpečení účtu"])
audit = logging.getLogger("eshop.security")


class Vstup(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)


class Zadost(Vstup):
    email: EmailStr = Field(max_length=120)


class ObnovaSpravcem(Vstup):
    soucasne: str = Field(min_length=1, max_length=128, repr=False)
    potvrzeno: Literal[True]


class NoveHeslo(Vstup):
    nove: str = Field(min_length=10, max_length=128, repr=False)
    potvrzeni: str = Field(min_length=10, max_length=128, repr=False)

    @field_validator("nove")
    @classmethod
    def pravidla(cls, value: str):
        return RegisterRequest._silne_heslo(value)

    @field_validator("potvrzeni")
    @classmethod
    def shoda(cls, value: str, info: ValidationInfo):
        if "nove" in info.data and value != info.data["nove"]:
            raise ValueError("Hesla se neshodují.")
        return value


class Zmena(NoveHeslo):
    soucasne: str = Field(min_length=1, max_length=128, repr=False)


class Reset(NoveHeslo):
    kod: str = Field(pattern=r"^[a-zA-Z0-9_-]{43}$", repr=False)


def _uloz(db, user, nove):
    if overeni_hesla(user.heslo_hash, nove):
        raise HTTPException(400, "Nové heslo se musí lišit od současného.")
    user.heslo_hash = hash_heslo(nove)
    zrus_obnovy(db, user.uzivatel_id)
    zarad(db, "zmena-hesla", ucet=user.uzivatel_id)
    db.commit()
    audit.info("Změna hesla účtu %d dokončena", user.uzivatel_id)


@router.post("/auth/password", status_code=204)
def zmena(data: Zmena, user: Uzivatel = Depends(get_current_user), db: Session = Depends(get_db)):
    puvodni = user.heslo_hash
    omez(db, "zmena", str(user.uzivatel_id), 5)
    db.refresh(user, with_for_update=True)
    if not user.aktivni or user.heslo_hash != puvodni or user.posledni_prihlaseni is None:
        raise HTTPException(401, "Přihlaste se prosím znovu.")
    if not overeni_hesla(user.heslo_hash, data.soucasne):
        raise HTTPException(403, "Současné heslo není správné.")
    _uloz(db, user, data.nove)


@router.get("/auth/recovery")
def dostupnost_obnovy() -> dict[str, bool]:
    return {"dostupna": get_settings().mail_mode != "disabled"}


@router.post("/auth/forgot-password", status_code=202)
def zadost(data: Zadost, request: Request, db: Session = Depends(get_db)):
    email = data.email.strip().lower()
    rezim = get_settings().mail_mode
    if (povoleno(db, "zadost-ip", klient(request), 20)
            and povoleno(db, "zadost-email", email, 3) and rezim != "disabled"):
        # Stejná cesta včetně zápisu i pro neznámou adresu. Prázdný cíl
        # vyřadí až pracovník fronty. Pod zámkem serializujeme se změnou hesla.
        row = db.execute(select(Uzivatel.uzivatel_id, Uzivatel.email)
                         .join(Zakaznik, Uzivatel.zakaznik_id == Zakaznik.zakaznik_id)
                         .where(Uzivatel.email == email, Uzivatel.aktivni == 1,
                                Zakaznik.aktivni == 1, Uzivatel.role == UzivatelRole.zakaznik)
                         .with_for_update()).first()
        # MySQL může porovnávat i bez diakritiky.
        zarad(db, OBNOVA, ucet=row[0] if row and row[1].lower() == email else None)
    db.commit()
    return {"detail": (
        "Pokud máte aktivní zákaznický účet, zkontrolujte svou e-mailovou schránku."
        if rezim == "smtp" else
        "V tomto školním demu se odkazy e-mailem neposílají. Zapomenuté heslo proto nelze obnovit."
    )}


@router.post("/auth/reset-password", status_code=204)
def obnovit(data: Reset, request: Request, db: Session = Depends(get_db)):
    omez(db, "reset-ip", klient(request), 20)
    chyba = HTTPException(400, "Odkaz již není platný. Požádejte o nový.")
    if get_settings().mail_mode == "disabled":
        raise chyba
    hledany = otisk(data.kod)
    uid = db.scalar(select(EmailUdalost.uzivatel_id).where(EmailUdalost.otisk == hledany))
    if not uid:
        raise chyba
    # Vždy účet před žádostí. Po čekání na zámek čteme aktuální hodnoty
    # obou řádků i při MySQL REPEATABLE READ.
    user = db.scalar(select(Uzivatel).where(Uzivatel.uzivatel_id == uid)
                     .with_for_update().execution_options(populate_existing=True))
    udalost = db.scalar(select(EmailUdalost).where(
        EmailUdalost.otisk == hledany, EmailUdalost.uzivatel_id == uid,
        EmailUdalost.druh == OBNOVA, EmailUdalost.zruseno.is_(None),
        EmailUdalost.rezim == get_settings().mail_mode
    ).with_for_update().execution_options(populate_existing=True))
    if (not user or not user.aktivni or user.role != UzivatelRole.zakaznik
            or not udalost or udalost.vytvoreno + PLATNOST <= utc_now_naive()
            or not db.scalar(select(Zakaznik.aktivni).where(
                Zakaznik.zakaznik_id == user.zakaznik_id).with_for_update())):
        raise chyba
    _uloz(db, user, data.nove)


@router.post("/admin/customers/{zakaznik_id}/reset-password", status_code=202)
def spravce(zakaznik_id: int, data: ObnovaSpravcem, admin: Uzivatel = Depends(get_current_admin),
            db: Session = Depends(get_db)):
    aid, puvodni = admin.uzivatel_id, admin.heslo_hash
    audit.info("Žádost o obnovu přístupu, správce %d, zákazník %d", aid, zakaznik_id)
    omez(db, "spravce", str(aid), 5)
    profil, cil = _zamkni_ucty(db, zakaznik_id, admin)
    if (admin.heslo_hash != puvodni or admin.posledni_prihlaseni is None
            or not overeni_hesla(admin.heslo_hash, data.soucasne)):
        raise HTTPException(403, "Ověření správce se nezdařilo.")
    if not profil.aktivni or not cil or not cil.aktivni or cil.role != UzivatelRole.zakaznik:
        raise HTTPException(409, "Obnovit lze pouze aktivní zákaznický účet.")
    if not povoleno(db, "cil", str(cil.uzivatel_id), 2):
        raise HTTPException(429, "Další žádost můžete vytvořit za 15 minut.")
    rezim = get_settings().mail_mode
    if rezim == "disabled":
        raise HTTPException(409, "Doručování odkazů je vypnuté. Přístup nelze obnovit.")
    zarad(db, OBNOVA, ucet=cil.uzivatel_id, spravce=aid)
    db.commit()
    return {"detail": "Žádost byla zařazena k odeslání na e-mail účtu." if rezim == "smtp"
            else "Žádost byla zařazena pouze k místnímu testu. E-mail se neodešle."}
