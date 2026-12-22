"""
Společné pomocníky pro administrátorské API (fáze 7).

`like_pattern` je záměrně duplikát logiky z products.py – products.py jsme
záměrně nedotýkali (zákaznické API musí zůstat nedotčené). Escapování `%`
a `_` zajišťuje, že vstup uživatele platí doslovně a nemůže měnit vzor LIKE.
"""
from __future__ import annotations


def like_pattern(raw: str) -> str:
    escaped = raw.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"
