"""
Autentizace zákazníků – registrace, přihlášení, odhlášení (u JWT = smazání tokenu
na klientu), profil `me`.

Role VŽDY vzniká jako `zakaznik`; administrátora vytváří pouze CLI
(`python -m app.cli_create_admin`), API na to nemá cestu.
"""
import logging

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import get_db
from ..limits import klient, omez
from ..outbox import zarad
from ..models import Uzivatel, UzivatelRole, Zakaznik
from ..schemas import (
    LoginRequest,
    ProfileUpdate,
    RegisterRequest,
    TokenResponse,
    UserOut,
)
from ..security import get_current_user, hash_heslo, overeni_hesla, token_vytvorit
from ..timeutil import utc_now_naive

logger = logging.getLogger("eshop.auth")

router = APIRouter(prefix="/auth", tags=["Autentizace"])


def _maskovany_email(email: str) -> str:
    """E-mail pro log bez PII: ponecháme jen první znak a doménu."""
    local, _, domena = email.partition("@")
    return f"{local[:1]}***@{domena}" if domena else "***"


def _user_out(user: Uzivatel) -> UserOut:
    return UserOut(
        uzivatel_id=user.uzivatel_id,
        email=user.email,
        role=user.role,
        jmeno=user.zakaznik.jmeno,
        prijmeni=user.zakaznik.prijmeni,
        telefon=user.zakaznik.telefon,
        zakaznik_id=user.zakaznik_id,
    )


def _vydani_tokenu(user: Uzivatel) -> TokenResponse:
    """Sjednocené vydání tokenu – login i registrace používají tutéž cestu."""
    token = token_vytvorit(user.uzivatel_id, user.role, user.heslo_hash)
    return TokenResponse(token=token, user=_user_out(user))


@router.post("/register", response_model=TokenResponse, status_code=201)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    """Zaregistruje zákazníka + vytvoří účet s rolí `zakaznik` a rovnou přihlásí."""
    if db.execute(select(Uzivatel).where(Uzivatel.email == payload.email)).scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Tento e-mail už je zaregistrovaný.")

    zakaznik = Zakaznik(
        jmeno=payload.jmeno.strip(),
        prijmeni=payload.prijmeni.strip(),
        email=payload.email,
        telefon=payload.telefon,
        aktivni=1,
    )
    db.add(zakaznik)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Tento e-mail už je zaregistrovaný.") from None

    # role NENÍ součástí vstupu – běžná registrace je vždycky `zakaznik`
    ucet = Uzivatel(
        zakaznik_id=zakaznik.zakaznik_id,
        email=payload.email,
        heslo_hash=hash_heslo(payload.heslo),
        role=UzivatelRole.zakaznik,
        posledni_prihlaseni=utc_now_naive(),
        aktivni=1,
    )
    db.add(ucet)
    try:
        db.flush()
        zarad(db, "potvrzeni-registrace", ucet=ucet.uzivatel_id)
        db.commit()
    except IntegrityError:
        # e-mail mezitím vložil někdo jiný (race mezi kontrolou a commitem)
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Tento e-mail už je zaregistrovaný."
        ) from None
    logger.info("Nový zákaznický účet %s", _maskovany_email(ucet.email))
    return _vydani_tokenu(ucet)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    """Ověří e-mail + heslo (Argon2id) a vydá token. Při neúspěchu jedná
    odpověď bez prozrazení, jestli existuje e-mail."""
    omez(db, "login-ip", klient(request), 100)
    ucet = db.execute(select(Uzivatel).where(Uzivatel.email == payload.email)).scalar_one_or_none()
    if ucet is None or not overeni_hesla(ucet.heslo_hash, payload.heslo):
        logger.warning("Neúspěšné přihlášení – e-mail %s", _maskovany_email(payload.email))
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Nesprávný e-mail nebo heslo.",
        )
    # První přihlášení po obnově vytvoří novou sůl pro vazbu JWT.
    puvodni_hash = ucet.heslo_hash
    db.refresh(ucet, with_for_update=True)
    if ucet.heslo_hash != puvodni_hash:
        raise HTTPException(status_code=401, detail="Přihlaste se prosím znovu.")
    if ucet.aktivni != 1:
        raise HTTPException(status_code=403, detail="Účet je deaktivován – kontaktujte podporu.")

    if ucet.posledni_prihlaseni is None:
        ucet.heslo_hash = hash_heslo(payload.heslo)
    ucet.posledni_prihlaseni = utc_now_naive()
    db.commit()
    return _vydani_tokenu(ucet)


@router.get("/me", response_model=UserOut)
def me(user: Uzivatel = Depends(get_current_user)) -> UserOut:
    """Ověří platnost tokenu a vrátí profil – frontend tak pozná, že session žije."""
    return _user_out(user)


@router.patch("/me", response_model=UserOut)
def upravit_profil(
    payload: ProfileUpdate,
    user: Uzivatel = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    if user.role != UzivatelRole.zakaznik:
        raise HTTPException(status_code=403, detail="Profil může upravit pouze zákazník.")
    kontakt = user.zakaznik
    kontakt.jmeno = payload.jmeno
    kontakt.prijmeni = payload.prijmeni
    kontakt.telefon = payload.telefon
    db.commit()
    return _user_out(user)
