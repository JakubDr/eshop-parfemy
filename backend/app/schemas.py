"""
Pydantic modely odpovědí (a později i požadavků).

Proč samostatná vrstva: API tak slibuje stabilni tvar, ktery se nemusi rovnat
sloupcum DB (a muze se vyvijet nezavisle na nich). ORM entity se do nich
prevadi pomoci `from_attributes=True`.
"""
from __future__ import annotations

from typing import Generic, Optional, TypeVar

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from .models import (
    Koncentrace,
    MetodaPlatby,
    StavObjednavky,
    StavPlatby,
    TypPohybu,
    Urceni,
    UzivatelRole,
)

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


class ShippingMethod(BaseModel):
    """Způsoby dopravy z DB (tabulka `zpusob_dopravy`). Checkout si z nich
    klient vybírá `doprava_id`; CENU vždy drží backend, klient ji neposílá."""

    doprava_id: int
    nazev: str
    cena: float
    odhad_dni: int
    sledovani: bool
    dobirka: bool
    dopravce_nazev: str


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


# ============================================================================
# Fáze 2 – autentizace
# ============================================================================


class RegisterRequest(BaseModel):
    """Registrace zákazníka. Role NIKDY nelze poslat z klientu – vždy vzniká `zakaznik`."""

    jmeno: str = Field(min_length=2, max_length=50)
    prijmeni: str = Field(min_length=2, max_length=50)
    email: EmailStr = Field(max_length=120)
    heslo: str = Field(min_length=10, max_length=128)
    telefon: str | None = Field(None, max_length=20)

    @field_validator("email", mode="before")
    @classmethod
    def _normalizuj_email(cls, hodnota: str) -> str:
        return str(hodnota).strip().lower()

    @field_validator("heslo")
    @classmethod
    def _silne_heslo(cls, hodnota: str) -> str:
        if not any(c.isdigit() for c in hodnota) or not any(c.isalpha() for c in hodnota):
            raise ValueError("Heslo musí obsahovat alespoň jedno písmeno a jednu číslici.")
        return hodnota


class LoginRequest(BaseModel):
    email: EmailStr = Field(max_length=120)
    heslo: str = Field(min_length=1, max_length=128)

    @field_validator("email", mode="before")
    @classmethod
    def _normalizuj_email(cls, hodnota: str) -> str:
        return str(hodnota).strip().lower()


class UserOut(BaseModel):
    """Veřejný profil uživatele – bez jakéhokoli stopu po heslu/hashi."""

    uzivatel_id: int
    email: str
    role: UzivatelRole
    jmeno: str
    prijmeni: str
    telefon: str | None = None
    zakaznik_id: int


class TokenResponse(BaseModel):
    token: str
    user: UserOut


# ============================================================================
# Fáze 2 – košík
# ============================================================================


class CartItemAddRequest(BaseModel):
    parfem_id: int = Field(ge=1)
    pocet: int = Field(ge=1, le=100)


class CartItemPatchRequest(BaseModel):
    """Nový celkový počet kusů (ne přírostek) – klient pak nemůže omylem násobit."""

    pocet: int = Field(ge=1, le=100)


class CartItemOut(BaseModel):
    polozka_id: int
    parfem_id: int
    nazev: str
    znacka_nazev: str
    kategorie_nazev: str
    koncentrace: Koncentrace
    objem_ml: float
    cena: float  # aktuální jednotková cena Z DB (backend ji nikdy nevěří z requestu)
    pocet: int
    soucet: float  # cena × počet, vypočteno backendem
    skladem: int


class CartOut(BaseModel):
    polozky: list[CartItemOut]
    pocet_polozek: int
    celkem_cena: float
    celkem_s_dopravou: dict[int, float] = Field(default_factory=dict)


# ============================================================================
# Fáze 2 – objednávky
# ============================================================================


class OrderCreateRequest(BaseModel):
    """Checkout. Ceny ani celková částka zde NIKDY nejsou – počítá je backend."""

    dorucovaci_ulice: str = Field(min_length=2, max_length=120)
    dorucovaci_mesto: str = Field(min_length=2, max_length=80)
    dorucovaci_psc: str = Field(min_length=2, max_length=10)
    dorucovaci_zeme: str = Field("CZ", pattern=r"^[A-Z]{2}$")
    doprava_id: int = Field(ge=1)
    platba_metoda: MetodaPlatby
    idempotency_klic: str = Field(
        min_length=36,
        max_length=36,
        pattern=r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
        description="UUID v4 vygenerované klientem – opakovaný požadování se stejným klíčem nevytvoří druhou objednávku.",
    )
    poznamka: str | None = Field(None, max_length=500)


class PlatbaOut(BaseModel):
    platba_id: int
    metoda: MetodaPlatby
    castka: float
    stav: StavPlatby
    datum_platby: str | None = None
    transakce: str | None = None


class HistorieOut(BaseModel):
    historie_id: int
    stav_od: StavObjednavky | None = None
    stav_do: StavObjednavky
    cas: str
    uzivatel_id: int | None = None
    poznamka: str | None = None


class OrderItemOut(BaseModel):
    polozka_id: int
    parfem_id: int
    nazev: str
    znacka_nazev: str
    cena_za_kus: float
    sleva_procent: float
    pocet: int
    soucet: float


class OrderDetail(BaseModel):
    objednavka_id: int
    zakaznik_id: int
    stav: StavObjednavky
    vytvoreno: str
    celkova_cena: float
    cena_dopravy: float
    dorucovaci_ulice: str
    dorucovaci_mesto: str
    dorucovaci_psc: str
    dorucovaci_zeme: str
    poznamka: str | None = None
    tracking_kod: str | None = None
    doprava_nazev: str
    dopravce_nazev: str
    platba: PlatbaOut | None = None
    polozky: list[OrderItemOut]
    historie: list[HistorieOut]


class OrderBrief(BaseModel):
    objednavka_id: int
    vytvoreno: str
    stav: StavObjednavky
    celkova_cena: float
    pocet_polozek: int


class AdminOrderOut(OrderBrief):
    """Pohled administrátora – navíc zákazník a jméno dopravce."""

    zakaznik_jmeno: str
    zakaznik_prijmeni: str
    zakaznik_email: str
    doprava_nazev: str


class StatusUpdateRequest(BaseModel):
    """Cílový stav objednávky – povolené přechody hlídá backend."""

    stav: StavObjednavky
    poznamka: str | None = Field(None, max_length=255)


class SkladovyPohybOut(BaseModel):
    pohyb_id: int
    parfem_id: int
    objednavka_id: int | None = None
    typ: TypPohybu
    zmena: int
    stav_po: int
    cas: str
