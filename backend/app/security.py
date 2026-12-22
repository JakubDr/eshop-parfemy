"""
Autentizační vrstva – hashování hesel (Argon2id) a JWT tokeny.

Pravidla, která tu držíme:
- Heslo nikdy neukládáme ani nevypisujeme v otevřené podobě.
- Token je kratší session (default 12 h), podepíšený tajným klíčem z prostředí.
- Role se rozhodují ZDE na backendu – frontend je jen ozdobný indikátor.
"""
import hmac
import logging
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Depends, HTTPException, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .models import Uzivatel, UzivatelRole

logger = logging.getLogger("eshop.security")

# Argon2id – doporučený profil pro interaktivní přihlašování (RFC 9126).
# Paměť 19 MiB, 2 průchody, 1 vlákno – rozumný kompromis bezpečnost × odezva.
_hasher = PasswordHasher(type=Type.ID, time_cost=2, memory_cost=19_456, parallelism=1)

_bearer = HTTPBearer(auto_error=False)


def hash_heslo(heslo: str) -> str:
    """Vytvoří Argon2id hash. Výsledek obsahuje i parametry – proto lze vždy ověřit."""
    return _hasher.hash(heslo)


def overeni_hesla(hash_hesla: str, heslo: str) -> bool:
    """Porovná heslo s hashem. Konstantní čas řeší Argon2 sám."""
    try:
        return _hasher.verify(hash_hesla, heslo)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def _verze_relace(heslo_hash: str) -> str:
    """Neprůhledná vazba na aktuální hash, samotný hash se do JWT nedostane."""
    return hmac.digest(get_settings().jwt_secret_key.encode(),
                       b"session-version:" + heslo_hash.encode(), "sha256").hex()


def token_vytvorit(uzivatel_id: int, role: str, heslo_hash: str) -> str:
    """Vydá JWT s ID uživatele a rolí. Klíč nikdy nekončí v logu."""
    s = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(uzivatel_id),
        "role": str(role),
        "ver": _verze_relace(heslo_hash),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=s.jwt_expire_minutes)).timestamp()),
    }
    return jwt.encode(payload, s.jwt_secret_key, algorithm=s.jwt_algorithm)


def token_rozebrat(token: str) -> dict:
    """Ověří podpis + expiraci; při jakékoli neplatnosti zahodí InvalidTokenError."""
    s = get_settings()
    return jwt.decode(token, s.jwt_secret_key, algorithms=[s.jwt_algorithm])


def _401(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=detail, headers={"WWW-Authenticate": "Bearer"})


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> Uzivatel:
    """Vyžádá `Authorization: Bearer <token>`; vrátí živého uživatele z DB.

    Token sám o sobě stačí – ověřujeme i to, že účet pořád existuje a je
    aktivní (správce může účet okamžitě vypnout i před vypršením tokenu).
    """
    if credentials is None:
        raise _401("Chybí přihlašovací token – přidejte ho do hlavičky Authorization.")
    try:
        payload = token_rozebrat(credentials.credentials)
    except jwt.ExpiredSignatureError:
        raise _401("Platnost přihlášení vypršela – přihlaste se znovu.") from None
    except jwt.InvalidTokenError:
        raise _401("Neplatný přihlašovací token.") from None
    user = db.get(Uzivatel, int(payload["sub"]))
    if user is None or user.aktivni != 1:
        raise _401("Účet neexistuje nebo byl deaktivován.")
    if user.posledni_prihlaseni is None or payload.get("ver") != _verze_relace(user.heslo_hash):
        raise _401("Přihlaste se prosím znovu.")
    return user


def get_current_admin(response: Response, user: Uzivatel = Depends(get_current_user)) -> Uzivatel:
    """Druhá pojistka: role musí být `admin` – rozhodnuto výhradně na backendu."""
    response.headers["Cache-Control"] = "private, no-store"
    if user.role != UzivatelRole.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tato operace je vyhrazena administrátorům.",
        )
    return user
