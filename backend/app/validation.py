"""
Sdílená validační pravidla zákaznických a dodacích údajů (fáze 8A).

Proč samostatný modul: pravidla používají Pydantic schémata i unit testy
z jednoho místa. Frontend má zrcadlovou vrstvu `frontend/src/validation.ts`
pro okamžitou zpětnou vazbu, ale ROZHODUJE VŽDY backend – nic, co backend
sám nekontroluje, se uživateli slíbit nesmí.

Rozlišujeme FORMÁLNÍ platnost tvaru od SKUTEČNÉHO OVĚŘENÍ EXISTENCE:
existenci PSČ v poštovním rejstříku ani shodu PSČ ↔ město aplikace bez
důvěryhodného datového zdroje nezjišťuje a nic takového nepředstírá.
"""
from __future__ import annotations

import re
import unicodedata

# Země s pětimístným PSČ ve formátu „XXX XX“ (československá konvence).
# Pozor: SK má pětimístné PSČ se stejným zápisem jako CZ. Ostatní země
# aplikace přijímá obecným mezinárodním pravidlem – česká pravidla na ně
# NEVKLÁDÁME (jiné země mají PSČ např. s písmeny nebo jinou délku).
ZEME_PSC_PETIMISTNE = frozenset({"CZ", "SK"})

# Povolené oddělovače v telefonním čísle: mezera, pomlčka, závorky, tečka,
# lomítko. Písmena telefon zamítá vždy.
_TEL_POVOLENE_RE = re.compile(r"^\+?(?:[0-9]|\([0-9]+\))(?:[ ./\-]?(?:[0-9]|\([0-9]+\)))*$")

# Symboly, které smí být uvnitř jména kromě písmen (Unicode) – zkratky,
# pomlčky, obě podoby apostrofu. Číslice a řídicí znaky jméno nesmí.
_JMENO_EXTRA_ZNAKY = frozenset(" -'’.\u00A0")


def normalizuj_mezery(hodnota: str | None) -> str:
    """Srazí veškeré vnitřní mezery na jednu, ořízne okrajové. None → prázdný řetězec."""
    return re.sub(r"\s+", " ", (hodnota or "").strip())


def normalizuj_psc(hodnota: str | None) -> str:
    """Odstraní všechny mezery uvnitř PSČ (`123 45` → `12345`) pro další práci."""
    return re.sub(r"\s+", "", (hodnota or "").strip())


def chyba_psc(hodnota: str | None, zeme: str | None) -> str | None:
    """Formální platnost PSČ podle země. Vrací českou hlášku, nebo None pokud tvar sedí.

    Existenci PSČ v poštovním rejstříku NEZJIŠŤUJE – to by vyžadovalo
    datový zdroj, který aplikace nemá; nic takového proto nepředstíráme.
    """
    zeme_kod = (zeme or "").strip().upper()
    if not zeme_kod:
        return "Zadejte kód země (např. CZ)."
    if len(zeme_kod) != 2 or not zeme_kod.isascii() or not zeme_kod.isalpha():
        return "Zadejte dvoupísmenný kód země (např. CZ, SK, DE)."
    kod = normalizuj_psc(hodnota)
    if not kod:
        return "Zadejte poštovní směrovací číslo."
    if zeme_kod in ZEME_PSC_PETIMISTNE:
        if not (kod.isascii() and kod.isdigit()):
            return f"PSČ pro {zeme_kod} musí být číslice – písmena v PSČ nepoužívejte."
        if len(kod) != 5:
            return f"PSČ pro {zeme_kod} musí mít přesně 5 číslic (např. 12345 nebo 123 45)."
        return None
    # Obecné mezinárodní pravidlo – jiným zemím nevnutujeme český vzor.
    if len(kod) < 2:
        return "PSČ musí mít alespoň 2 znaky."
    if len(kod) > 10:
        return "PSČ může mít pro tuto zemi nejvýše 10 znaků."
    if not re.fullmatch(r"[0-9A-Za-z]+(?:-[0-9A-Za-z]+)*", kod):
        return "PSČ pro tuto zemi může obsahovat jen číslice, písmena a spojovníky mezi nimi."
    if zeme_kod == "PL" and not re.fullmatch(r"[0-9]{2}-[0-9]{3}", kod):
        return "Zadejte polské PSČ ve tvaru 00-000."
    delka = {"DE": 5, "AT": 4}.get(zeme_kod)
    if delka and (len(kod) != delka or not kod.isdigit()):
        return f"PSČ pro {zeme_kod} musí mít přesně {delka} " + ("číslice." if delka == 4 else "číslic.")
    return None


def normalizuj_psc_k_ulozeni(hodnota: str | None, zeme: str | None) -> str:
    """Konečný zápis uložený do objednávky: pro CZ/SK konvence „XXX XX“
    (shodná se školními daty), jinak hodnota bez vnitřních mezer."""
    kod = normalizuj_psc(hodnota)
    if (zeme or "").strip().upper() in ZEME_PSC_PETIMISTNE and len(kod) == 5 and (kod.isascii() and kod.isdigit()):
        return f"{kod[:3]} {kod[3:]}"
    return kod


def chyba_telefon(hodnota: str | None) -> str | None:
    """Telefon je VOLITELNÉ pole – prázdná hodnota prochází vždy.

    Povolený tvar: volitelné `+` pouze na začátku, číslice oddělované
    mezerami, pomlčkami, závorkami, tečkou nebo lomítkem. Rozsah 5–15
    číslic odpovídá mezinárodnímu standardu E.164 (česká čísla mají
    9 číslic, s předvolbou +420 celkem 12 – to hlídáme jen u explicitní
    předvolby, aby zahraniční čísla zůstala legitimní).
    """
    if hodnota is None:
        return None
    v = normalizuj_mezery(hodnota)
    if not v:
        return None  # pole je nepovinné
    if len(v) > 20:
        return "Telefon může mít nejvýše 20 znaků včetně mezer."
    if "+" in v[1:]:
        return "Symbol + může telefonní číslo obsahovat jen na začátku."
    if not _TEL_POVOLENE_RE.fullmatch(v):
        return "Telefon může obsahovat jen číslice (volitelné + na začátku), mezery, pomlčky, závorky, tečku nebo lomítko."
    cislice = re.sub(r"\D", "", v)
    if len(cislice) < 5:
        return "Telefonní číslo je příliš krátké – zadejte alespoň 5 číslic."
    if len(cislice) > 15:
        return "Telefonní číslo je příliš dlouhé – mezinárodní standard připouští nejvýše 15 číslic."
    if v.startswith("+") and cislice.startswith("420") and len(cislice) != 12:
        return "České číslo s předvolbou +420 má mít 9 číslic za předvolbou (celkem 12), např. +420 600 123 456."
    return None


def normalizuj_telefon(hodnota: str | None) -> str | None:
    """Ponechá čitelný rozpis (jedna mezera místo libovolné řady bílých znaků),
    prázdnou hodnotu vrátí jako None, aby se v DB neukládaly prázdné řetězce."""
    if hodnota is None:
        return None
    v = normalizuj_mezery(hodnota)
    return v or None


def chyba_jmeno(hodnota: str | None, label: str) -> str | None:
    """Jméno/příjmení: po oříznutí 2–50 znaků, povinné písmeno, diakritika,
    pomlčky, apostrofy a více částí jména jsou legitimní.

    Záměrně NEVYTVÁŘÍME přehnaně strikní vzor – povolujeme libovolná
    Unicode písmena (čeština, ale i francouzština, řečtina, asijské abecedy),
    zakazujeme jen to, co jméno nemůže obsahovat: číslice, řídicí znaky a
    ostatní symboly kromě mezery, pomlčky, apostrofu a tečky.
    """
    v = normalizuj_mezery(hodnota)
    if not v:
        return f"Zadejte {label.lower()}."
    if len(v) < 2:
        return f"{label} musí mít alespoň 2 znaky."
    if len(v) > 50:
        return f"{label} může mít nejvýše 50 znaků."
    if any(unicodedata.category(c) in {"Cc", "Cf"} for c in v):
        return f"{label} obsahuje neviditelné řídicí znaky."
    if not any(c.isalpha() for c in v):
        return f"{label} musí obsahovat alespoň jedno písmeno."
    for c in v:
        if c.isalpha() or unicodedata.category(c).startswith("M") or c in _JMENO_EXTRA_ZNAKY:
            continue
        return f"{label} může obsahovat jen písmena (i s diakritikou), mezery, pomlčky, apostrofy a tečky."
    return None


def normalizuj_jmeno(hodnota: str | None) -> str:
    return normalizuj_mezery(hodnota)


def chyba_adresni_radek(hodnota: str | None, label: str) -> str | None:
    """Ulice / součást souhrnného adresního řádku (max 120 znaků).

    Legitimní je „125/7“, „12A“, „nám. Míru 4“ i obec bez názvu ulice
    (samotné číslo popisné). Ulici proto NEVYNUCUJEME.
    """
    v = normalizuj_mezery(hodnota)
    if not v:
        return "Zadejte ulici a číslo popisné."
    if len(v) > 120:
        return f"{label} může mít nejvýše 120 znaků."
    if any(unicodedata.category(c) in {"Cc", "Cf"} for c in v):
        return f"{label} obsahuje neviditelné řídicí znaky."
    if not any(c.isalnum() for c in v):
        return f"{label} musí obsahovat alespoň jedno písmeno nebo číslici."
    if not re.search(r"[0-9]", v):
        return "Doplňte číslo domu."
    return None


def chyba_mesto(hodnota: str | None) -> str | None:
    """Město: pravidla adresního řádku + musí obsahovat písmeno (samotné
    číslo jako „12345“ městem není) a maximálně 80 znaků."""
    v = normalizuj_mezery(hodnota)
    if not v:
        return "Zadejte město."
    if len(v) < 2:
        return "Město musí mít alespoň 2 znaky."
    if len(v) > 80:
        return "Město může mít nejvýše 80 znaků."
    if any(unicodedata.category(c) in {"Cc", "Cf"} for c in v):
        return "Město obsahuje neviditelné řídicí znaky."
    if not any(c.isalpha() for c in v):
        return "Město musí obsahovat alespoň jedno písmeno."
    return None
