"""Demo pobočky pro konkrétní služby ze školního číselníku."""
_MISTA = (
    ("Praha", "11000", "Šafránová 12", "Pasáž"),
    ("Brno", "60200", "Kosatcová 7", "Galerie"),
    ("Ostrava", "70200", "Vanilková 21", "Tržnice"),
    ("Plzeň", "30100", "Fialková 8", "Park"),
)


def pobocky(doprava_id: int, nazev: str) -> list[dict]:
    if nazev in ("Z-BOX", "PPL Parcelbox"):
        typ = "Box"
    elif nazev in ("Výdejní místo Zásilkovny", "Balíkovna"):
        typ = "Pobočka"
    else:
        return []
    return [
        dict(id=f"{doprava_id}-{psc}", nazev=f"Demo · {nazev} – {budova}",
             typ=typ, mesto=mesto, psc=psc, ulice=ulice,
             otevreno="Nonstop" if typ == "Box" else "Po–Pá 9–18 h")
        for mesto, psc, ulice, budova in _MISTA
    ]
