"""
Pydantic modely odpovědí (a později i požadavků).

Proč samostatná vrstva: API tak slibuje stabilni tvar, ktery se nemusi rovnat
sloupcum DB (a muze se vyvijet nezavisle na nich). ORM entity se do nich
prevadi pomoci `from_attributes=True`.
"""
from __future__ import annotations

from typing import Generic, Optional, TypeVar

from pydantic import BaseModel, ConfigDict, Field

from .models import Koncentrace, Urceni

T = TypeVar("T")


class HealthResponse(BaseModel):
    status: str = "ok"
    db: str = Field(description="`ok` kdyz se podarilo provest SELECT 1")
    db_check_ms: float = Field(description="doba overeni DB v milisekundach")


class Brand(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    znacka_id: int
    nazev: str
    zeme_puvodu: Optional[str] = None
    rok_zalozeni: Optional[int] = None
    web: Optional[str] = None
    pocet_parfmu: int = 0


class Category(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    kategorie_id: int
    nazev: str
    urceni: Urceni
    popis: Optional[str] = None
    aktivni: bool  # dump tinyint 0/1 – Pydantic převede cislo na bool
    pocet_parfmu: int = 0


class ProductBrief(BaseModel):
    """polozka katalogu – vsechno, co potrebujeme v seznamu."""

    parfem_id: int
    nazev: str
    koncentrace: Koncentrace
    objem_ml: float
    cena: float
    skladem: int
    hodnoceni: Optional[float] = None
    znacka_id: int
    kategorie_id: int
    znacka_nazev: str
    kategorie_nazev: str
    urceni: Urceni


class ProductDetail(ProductBrief):
    """detail produktu – plus popis a plne informace o znacke/kategorii."""

    # from_attributes: nested znacka/kategorie dostáváme jako ORM entity,
    # Pydantic je z nich musí přečíst atributy (ne klíče dictu).
    model_config = ConfigDict(from_attributes=True)

    popis: Optional[str] = None
    znacka: Brand
    kategorie: Category


class Page(BaseModel, Generic[T]):
    """Univerzalni obalka pro stránkované výsledky."""

    items: list[T]
    total: int
    page: int
    page_size: int
    pages: int
