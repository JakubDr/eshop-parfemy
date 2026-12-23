"""
Pydantic modely odpovědí (a později i požadavků).

Proč samostatná vrstva: API tak slibuje stabilni tvar, ktery se nemusi rovnat
sloupcum DB (a muze se vyvijet nezavisle na nich). ORM entity se do nich
prevadi pomoci `from_attributes=True`.
"""
from __future__ import annotations

from typing import Generic, Optional, TypeVar

import re
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, ValidationInfo, field_validator

from .models import (
    Koncentrace,
    MetodaPlatby,
    StavObjednavky,
    StavPlatby,
    TypPohybu,
    Urceni,
    UzivatelRole,
)
from .validation import (
    chyba_adresni_radek,
    chyba_jmeno,
    chyba_mesto,
    chyba_psc,
    chyba_telefon,
    normalizuj_jmeno,
    normalizuj_psc_k_ulozeni,
    normalizuj_telefon,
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

    mista: list[dict] = []
    demo_platby: bool = False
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


class Kontakt(BaseModel):
    jmeno: str
    prijmeni: str
    telefon: str | None = None

    @field_validator("jmeno")
    @classmethod
    def _overeni_jmena(cls, hodnota: str) -> str:
        chyba = chyba_jmeno(hodnota, "Jméno")
        if chyba:
            raise ValueError(chyba)
        return normalizuj_jmeno(hodnota)

    @field_validator("prijmeni")
    @classmethod
    def _overeni_prijmeni(cls, hodnota: str) -> str:
        chyba = chyba_jmeno(hodnota, "Příjmení")
        if chyba:
            raise ValueError(chyba)
        return normalizuj_jmeno(hodnota)

    @field_validator("telefon")
    @classmethod
    def _overeni_telefonu(cls, hodnota: str | None) -> str | None:
        if hodnota is None:
            return None
        chyba = chyba_telefon(hodnota)
        if chyba:
            raise ValueError(chyba)
        return normalizuj_telefon(hodnota)


class ProfileUpdate(Kontakt):
    """Úplná náhrada kontaktu. Prázdný telefon se posílá výslovně."""

    model_config = ConfigDict(extra="forbid")
    telefon: str | None


class RegisterRequest(Kontakt):
    """Registrace zákazníka. Role NIKDY nelze poslat z klientu – vždy vzniká `zakaznik`.

    Jméno, příjmení a telefon prochází sdílenými pravidly v `app/validation.py`
    (fáze 8A) – backend je autorita, frontend jen předznamenává.
    """

    email: EmailStr = Field(max_length=120)
    heslo: str = Field(min_length=10, max_length=128)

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


class KontaktNakupu(Kontakt):
    email: EmailStr = Field(max_length=120)


class OrderCreateRequest(BaseModel):
    """Checkout. Ceny ani celková částka zde NIKDY nejsou – počítá je backend.

    Adresa prochází sdílenými pravidly z `app/validation.py` (fáze 8A):
    PSČ podle země (CZ/SK pětimístné, ostatní obecně), ulice i obce bez
    názvu ulice, město s povinným písmenem. `dorucovaci_zeme` je schválně
    před `dorucovaci_psc`, aby validátor PSČ znal cílovou zemi.
    """

    kontakt: KontaktNakupu | None = None
    misto_id: str | None = Field(None, max_length=32)
    dorucovaci_ulice: str = Field(min_length=1, max_length=120)
    dorucovaci_mesto: str = Field(min_length=2, max_length=80)
    dorucovaci_zeme: str = Field("CZ", pattern=r"^[A-Z]{2}$")
    dorucovaci_psc: str = Field(min_length=2, max_length=10)
    doprava_id: int = Field(ge=1)
    platba_metoda: MetodaPlatby
    idempotency_klic: str = Field(
        min_length=36,
        max_length=36,
        pattern=r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
        description="UUID v4 vygenerované klientem – opakovaný požadování se stejným klíčem nevytvoří druhou objednávku.",
    )
    poznamka: str | None = Field(None, max_length=500)

    @field_validator("dorucovaci_ulice", mode="before")
    @classmethod
    def _overeni_ulice(cls, hodnota: str) -> str:
        chyba = chyba_adresni_radek(hodnota, "Ulice a číslo popisné")
        if chyba:
            raise ValueError(chyba)
        return re.sub(r"\s+", " ", str(hodnota).strip())

    @field_validator("dorucovaci_mesto", mode="before")
    @classmethod
    def _overeni_mesta(cls, hodnota: str) -> str:
        chyba = chyba_mesto(hodnota)
        if chyba:
            raise ValueError(chyba)
        return re.sub(r"\s+", " ", str(hodnota).strip())

    @field_validator("dorucovaci_zeme", mode="before")
    @classmethod
    def _overeni_zeme(cls, hodnota: str) -> str:
        kod = str(hodnota).strip().upper()
        if not kod:
            raise ValueError("Zadejte kód země (např. CZ).")
        if len(kod) != 2 or not kod.isalpha() or not kod.isascii():
            raise ValueError("Zadejte dvoupísmenný kód země (např. CZ, SK, DE).")
        return kod

    @field_validator("dorucovaci_psc", mode="before")
    @classmethod
    def _overeni_psc(cls, hodnota: str, info: ValidationInfo) -> str:
        # Zemi čteme z dříve zpracovaných polí; pokud ještě nebyla platná,
        # ověříme PSČ českým vzorem (zemi stejně nahlásí vlastní validátor).
        zeme = str(info.data.get("dorucovaci_zeme", "CZ"))
        chyba = chyba_psc(hodnota, zeme)
        if chyba:
            raise ValueError(chyba)
        return normalizuj_psc_k_ulozeni(hodnota, zeme)

    @field_validator("dorucovaci_ulice", "dorucovaci_mesto", "dorucovaci_zeme", "dorucovaci_psc", mode="before")
    @classmethod
    def _text_adresy(cls, hodnota: object) -> str:
        if not isinstance(hodnota, str):
            raise ValueError("Zadejte text.")
        return hodnota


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
    host: bool = False
    kontakt: dict | None = None
    misto: dict | None = None
    rezervace_do: str | None = None
    simulace: bool = False
    lze_simulovat: bool = False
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

    host: bool = False
    zakaznik_jmeno: str
    zakaznik_prijmeni: str
    zakaznik_email: str
    doprava_nazev: str


class AdminZakaznikBrief(BaseModel):
    """Údaje o zákazníkovi v administrátorském detailu objednávky –
    nikdy bez hesla/hashu, které v odpovědi nikdy nejsou."""

    zakaznik_id: int
    jmeno: str
    prijmeni: str
    email: str
    telefon: str | None = None
    aktivni: bool


class AdminOrderDetail(OrderDetail):
    """Detail objednávky pro administrátora – zákaznický detail plus
    identifikace zákazníka (běžný zákazník nic navíc nedostává)."""

    zakaznik: AdminZakaznikBrief | None = None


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


# ============================================================================
# Fáze 7 – administrace: zákazníci, produkty, sklad, přehled.
# Odpovídají rozšířením API v app/api/admin*.py – nový tvar odpovědí,
# žádná existující pole se nemění (zpětná kompatibilita zákaznického API).
# ============================================================================

# Práh „nízká zásoba“ – sdílený pro seznam produktů i přehled.
NIZKA_ZASOBA = 3


class AdminZakaznikOut(BaseModel):
    """Zákazník v administraci – žádná pole hesla ani hashu (nikdy se
    nikam nedostávají; účet jen indikuje, zda má login)."""

    zakaznik_id: int
    jmeno: str
    prijmeni: str
    email: str
    telefon: str | None = None
    registrace: str
    aktivni: bool
    ma_uctet: bool
    ucet_aktivni: bool | None = None  # None pokud účet neexistuje
    pocet_objednavek: int
    hodnota_nestornovanych: float


class AdminZakaznikDetail(BaseModel):
    lze_obnovit_pristup: bool
    zakaznik: AdminZakaznikOut
    objednavky: list[OrderBrief]


class AdminZakaznikEditRequest(BaseModel):
    """Upravit lze pouze jméno, příjmení a telefon. E-mail je unikátní klíč
    napojený na účet – mění se výhradně přes CLI operátora. Role se přes API
    nikdy nenastavuje (vstup je zakázaný)."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    jmeno: str | None = Field(None, min_length=2, max_length=50)
    prijmeni: str | None = Field(None, min_length=2, max_length=50)
    telefon: str | None = Field(None, max_length=20)

    @field_validator("telefon")
    @classmethod
    def _telefon(cls, hodnota: str | None) -> str | None:
        if not hodnota:
            return None
        if not re.fullmatch(r"\+?[0-9 ()-]+", hodnota) or sum(c.isdigit() for c in hodnota) < 5:
            raise ValueError("Zkontrolujte telefonní číslo.")
        return hodnota

    @field_validator("jmeno", "prijmeni")
    @classmethod
    def _povinne(cls, hodnota):
        if hodnota is None:
            raise ValueError("Jméno a příjmení jsou povinné.")
        return hodnota


class AdminProductOut(BaseModel):
    """Správovský pohled na produkt – zásoba + příznaky upozornění."""

    parfem_id: int
    nazev: str
    koncentrace: Koncentrace
    objem_ml: float
    cena: float
    skladem: int
    znacka_id: int
    kategorie_id: int
    znacka_nazev: str
    kategorie_nazev: str
    urceni: Urceni
    nizka_zasoba: bool
    vyprodano: bool


class AdminPohybOut(BaseModel):
    """Skladový pohyb i s názvem zboží – aby administrace nemusela
    dohledávat produkty zvlášť."""

    pohyb_id: int
    parfem_id: int
    parfem_nazev: str
    znacka_nazev: str
    objednavka_id: int | None = None
    typ: TypPohybu
    zmena: int
    stav_po: int
    uzivatel_id: int | None = None
    uzivatel_email: str | None = None
    poznamka: str | None = None
    cas: str


class AdminProductDetail(BaseModel):
    """Detail spravovaného produktu – plné údaje + posledních 10 pohybů."""

    model_config = ConfigDict(from_attributes=True)

    parfem_id: int
    nazev: str
    koncentrace: Koncentrace
    objem_ml: float
    cena: float
    skladem: int
    hodnoceni: Optional[float] = None
    popis: Optional[str] = None
    znacka_id: int
    kategorie_id: int
    znacka_nazev: str
    kategorie_nazev: str
    urceni: Urceni
    nizka_zasoba: bool
    vyprodano: bool
    znacka: Brand
    kategorie: Category
    posledni_pohyby: list[AdminPohybOut]


class AdminProductCreateRequest(BaseModel):
    """Nový produkt – zásoba se zakládá přes skladový ledger (žádné
    přímé psaní do sloupce zásoby bez pohybu)."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    nazev: str = Field(min_length=2, max_length=120)
    znacka_id: int = Field(ge=1)
    kategorie_id: int = Field(ge=1)
    koncentrace: Koncentrace
    objem_ml: Decimal = Field(gt=0, le=2000, decimal_places=1)
    cena: Decimal = Field(gt=0, le=999_999, decimal_places=2)
    popis: str | None = Field(None, max_length=4000)
    pocetni_zasoba: int = Field(0, ge=0, le=30_000)


class AdminProductPatchRequest(BaseModel):
    """Úprava spravovaných atributů. Zásoba se zde NIKDY nemění – ta jde
    výhradně přes skladový endpoint (ledger)."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    nazev: str | None = Field(None, min_length=2, max_length=120)
    popis: str | None = Field(None, max_length=4000)
    cena: Decimal | None = Field(None, gt=0, le=999_999, decimal_places=2)
    koncentrace: Koncentrace | None = None
    objem_ml: Decimal | None = Field(None, gt=0, le=2000, decimal_places=1)
    znacka_id: int | None = Field(None, ge=1)
    kategorie_id: int | None = Field(None, ge=1)

    @field_validator("nazev", "cena", "objem_ml", "znacka_id", "kategorie_id", "koncentrace")
    @classmethod
    def _povinne(cls, hodnota):
        if hodnota is None:
            raise ValueError("Povinnou hodnotu nelze smazat.")
        return hodnota


class AdminStockAdjustRequest(BaseModel):
    """Ruční skladová korekce – důvod je povinný (bez něj pohyb nevznikne)."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    zmena: int = Field(description="Kladné = naskladnění, záporné = vyskladnění")
    dovod: str = Field(min_length=3, max_length=255)

    @field_validator("zmena")
    @classmethod
    def _zmena_neni_nula(cls, hodnota: int) -> int:
        if hodnota == 0:
            raise ValueError("Změna zásoby nesmí být nula.")
        if abs(hodnota) > 100_000:
            raise ValueError("Příliš velká změna.")
        return hodnota


class AdminStavRozdeneleni(BaseModel):
    stav: StavObjednavky
    pocet: int
    hodnota: float


class AdminTopProdukt(BaseModel):
    parfem_id: int
    nazev: str
    znacka_nazev: str
    kusy_prodej: int


class AdminDenniBod(BaseModel):
    trzby: float
    den: str  # YYYY-MM-DD (UTC)
    objednavek: int
    hodnota: float


class AdminDashboardOut(BaseModel):
    """Přehled administrace – všechna čísla počítá SQL agregací, nic se
    nesesbírá do paměti klienta."""

    zakazniku_celkem: int
    zakazniku_aktivnich: int
    objednavek_celkem: int
    objednavek_nova: int  # aktuálně ve stavu „nova“ (čeká na vyřízení)
    objednavek_v_obdobi: int  # nestornované vytvořené v okně od–do
    produktu_celkem: int
    produktu_nizka_zasoba: int
    produktu_vyprodanych: int
    hodnota_nestornovanych: float  # všechna období, bez stornovaných
    trzby_v_obdobi: float
    trzby_zaplacene: float  # jen skutečně zaplacené platby (ne slibované)
    posledni_objednavky: list[AdminOrderOut]
    rozdeleni_stavu: list[AdminStavRozdeneleni]
    top_prodej: list[AdminTopProdukt]
    denni_rada: list[AdminDenniBod]  # nestornované objednávky po dnech
    obdobi_od: str
    obdobi_do: str
