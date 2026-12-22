"""
Společné pomocníky pro administrátorské API (fáze 7).

`like_pattern` je záměrně duplikát logiky z products.py – products.py jsme
záměrně nedotýkali (zákaznické API musí zůstat nedotčené). Escapování `%`
a `_` zajišťuje, že vstup uživatele platí doslovně a nemůže měnit vzor LIKE.
"""
from __future__ import annotations

from urllib.parse import unquote

from fastapi import Header, HTTPException, Query


def like_pattern(raw: str) -> str:
    escaped = raw.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def customer_search(
    q: str | None = Query(None, min_length=1, max_length=120, description="Kompatibilita se staršími klienty"),
    search: str | None = Header(None, alias="X-Admin-Search", max_length=1440,
                                description="Hledaný výraz v kódování encodeURIComponent"),
) -> str | None:
    """V rozhraní nepíšeme jména ani e-maily do URL přístupových logů."""
    if search is None:
        return q
    try:
        term = unquote(search, errors="strict").strip()
    except UnicodeDecodeError:
        raise HTTPException(422, "Neplatné kódování dotazu.") from None
    if q is not None or not 1 <= len(term) <= 120 or not term.isprintable():
        raise HTTPException(422, "Zadejte jeden hledaný výraz do 120 znaků.")
    return term
