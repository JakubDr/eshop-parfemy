"""
Interaktivní CLI pro vytvoření PRVÉHO administrátora.

Proč CLI, ne API? Běžná registrace (`POST /api/auth/register`) vždy vytvoří
účet s rolí `zakaznik`. Vytvoření administrátora musí být řízená operace
člověka s přístupem k serveru/databázi – proto tento skript, ne endpoint.

Bezpečnost:
- Heslo se nikdy nevkládá jako argument (objevilo by se v historii shellu
  ani ve výpisu procesů) – ptáme se přes `getpass` (nezobrazuje se).
- Skript odmítne běžet neinteraktivně (žádné heslo nesmí přijít z roury).
- Do logů/výpisů se nikdy nedostane heslo ani hash.

Použití (uvnitř kontejneru `backend`, nebo lokálně s venv + spuštěnou DB):
    python -m app.cli_create_admin
"""
import getpass
import re
import sys

from sqlalchemy import select

from .db import SessionLocal
from .models import Uzivatel, UzivatelRole, Zakaznik
from .security import hash_heslo

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _ptej(text: str) -> str:
    return input(text).strip()


def _heslo_získej() -> str:
    """Zeptá se na heslo dvakrát přes getpass (bez ozdobného výpisu znaků)."""
    while True:
        heslo = getpass.getpass("Heslo (min. 10 znaků, obsahuje písmeno i číslici): ")
        if len(heslo) < 10:
            print("→ Heslo je příliš krátké, zkus to znovu.", file=sys.stderr)
            continue
        if not any(c.isdigit() for c in heslo) or not any(c.isalpha() for c in heslo):
            print("→ Heslo musí obsahovat alespoň jedno písmeno a jednu číslici.", file=sys.stderr)
            continue
        potvrzeni = getpass.getpass("Heslo znovu pro potvrzení: ")
        if heslo != potvrzeni:
            print("→ Zadání se neshodují, opakujeme od začátku.", file=sys.stderr)
            continue
        return heslo


def main() -> int:
    if not sys.stdin.isatty():
        print("CHYBA: skript musí běžet interaktivně (heslo nesmí přijít z roury).", file=sys.stderr)
        return 2

    print("Vytvoření administrátorského účtu (role `admin`).")
    print("Pozn.: pokud e-mail už existuje u zákaznického profilu, účet se k němu jen přiřadí.")

    email = _ptej("E-mail administrátora: ").lower()
    if not _EMAIL_RE.match(email):
        print("CHYBA: neplatný formát e-mailu.", file=sys.stderr)
        return 2

    jmeno = _ptej("Jméno: ")
    prijmeni = _ptej("Příjmení: ")
    if len(jmeno) < 2 or len(prijmeni) < 2:
        print("CHYBA: jméno i příjmení musí mít alespoň 2 znaky.", file=sys.stderr)
        return 2

    heslo = _heslo_získej()

    with SessionLocal() as db:
        if db.execute(select(Uzivatel).where(Uzivatel.email == email)).scalar_one_or_none():
            print("CHYBA: tento e-mail už účet má – administrátora takto vytvořit nelze.", file=sys.stderr)
            return 1

        zakaznik = db.execute(
            select(Zakaznik).where(Zakaznik.email == email)
        ).scalar_one_or_none()
        if zakaznik is None:
            zakaznik = Zakaznik(jmeno=jmeno, prijmeni=prijmeni, email=email, telefon=None, aktivni=1)
            db.add(zakaznik)
            db.flush()
            vazba = f"vytvořen nový zákaznický profil #{zakaznik.zakaznik_id}"
        else:
            vazba = f"napojeno na existující zákaznický profil #{zakaznik.zakaznik_id}"

        ucet = Uzivatel(
            zakaznik_id=zakaznik.zakaznik_id,
            email=email,
            heslo_hash=hash_heslo(heslo),
            role=UzivatelRole.admin,
            aktivni=1,
        )
        db.add(ucet)
        db.commit()
        print(f"OK: administrátor #{ucet.uzivatel_id} ({email}) – {vazba}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
