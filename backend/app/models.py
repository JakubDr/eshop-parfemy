"""
ORM modely – zrcadli dump `eshop_parfemy` (9 tabulek).

Proce tu nejsou CHECK omezeni: ty drzi SQL dump (a MySQL je hlida na urovni
DB). ORM je pouze prostredek pro cteni/psani dotazu. Navic by SQLite
nahrada ve testech neumela napr. `regexp_like` z dumpu.

Jmena sloupcu zustavaji ceska (jako v dumpu) – data tak lze primo srovnavat
s puvodnim projektem.
"""
from __future__ import annotations

import enum
from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    JSON,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base
from .types import (
    BigIntUnsigned,
    IntUnsigned,
    SmallIntUnsigned,
    TinyInt,
    TinyIntUnsigned,
    Year,
    char_type,
)


# === slovnikove typy (presne hodnoty z dumpu, bez diakritiky) =================
class Urceni(enum.StrEnum):
    damska = "damska"
    panska = "panska"
    unisex = "unisex"
    detska = "detska"


class Koncentrace(enum.StrEnum):
    EDC = "EDC"
    EDT = "EDT"
    EDP = "EDP"
    Parfum = "Parfum"
    Extrait = "Extrait"


class StavObjednavky(enum.StrEnum):
    nova = "nova"
    zaplacena = "zaplacena"
    odeslana = "odeslana"
    dorucena = "dorucena"
    stornovana = "stornovana"


class MetodaPlatby(enum.StrEnum):
    platebni_karta = "platebni_karta"
    bankovni_prevod = "bankovni_prevod"
    dobirka = "dobirka"
    hotovost = "hotovost"


class StavPlatby(enum.StrEnum):
    cekajici = "cekajici"
    zaplacena = "zaplacena"
    odmitnuta = "odmitnuta"
    vracena = "vracena"


class UzivatelRole(enum.StrEnum):
    zakaznik = "zakaznik"
    admin = "admin"


class TypPohybu(enum.StrEnum):
    prodej = "prodej"
    prijem = "prijem"
    vraceni = "vraceni"
    korekce = "korekce"


class Zakaznik(Base):
    __tablename__ = "zakaznik"

    zakaznik_id: Mapped[int] = mapped_column(IntUnsigned, primary_key=True, autoincrement=True)
    jmeno: Mapped[str] = mapped_column(String(50))
    prijmeni: Mapped[str] = mapped_column(String(50))
    email: Mapped[str] = mapped_column(String(120), unique=True)
    telefon: Mapped[Optional[str]] = mapped_column(String(20))
    datum_narozeni: Mapped[Optional[date]] = mapped_column(Date)
    registrace: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    aktivni: Mapped[int] = mapped_column(TinyInt, server_default=text("'1'"))
    poznamka: Mapped[Optional[str]] = mapped_column(Text)

    objednavky: Mapped[list["Objednavka"]] = relationship(back_populates="zakaznik")


class Znacka(Base):
    __tablename__ = "znacka"

    znacka_id: Mapped[int] = mapped_column(SmallIntUnsigned, primary_key=True, autoincrement=True)
    nazev: Mapped[str] = mapped_column(String(80), unique=True)
    zeme_puvodu: Mapped[Optional[str]] = mapped_column(char_type(2))
    rok_zalozeni: Mapped[Optional[int]] = mapped_column(Year)
    web: Mapped[Optional[str]] = mapped_column(String(255))

    parfemy: Mapped[list["Parfem"]] = relationship(back_populates="znacka")


class Kategorie(Base):
    __tablename__ = "kategorie"

    kategorie_id: Mapped[int] = mapped_column(SmallIntUnsigned, primary_key=True, autoincrement=True)
    nazev: Mapped[str] = mapped_column(String(60))
    urceni: Mapped[Urceni] = mapped_column(Enum(Urceni, name="urceni"))
    popis: Mapped[Optional[str]] = mapped_column(Text)
    aktivni: Mapped[int] = mapped_column(TinyInt, server_default=text("'1'"))

    __table_args__ = (
        UniqueConstraint("nazev", "urceni", name="uq_kategorie_nazev_urceni"),
    )

    parfemy: Mapped[list["Parfem"]] = relationship(back_populates="kategorie")


class Dopravce(Base):
    __tablename__ = "dopravce"

    dopravce_id: Mapped[int] = mapped_column(SmallIntUnsigned, primary_key=True, autoincrement=True)
    nazev: Mapped[str] = mapped_column(String(80), unique=True)
    web: Mapped[Optional[str]] = mapped_column(String(255))
    telefon: Mapped[Optional[str]] = mapped_column(String(25))
    aktivni: Mapped[int] = mapped_column(TinyInt, server_default=text("'1'"))

    zpusoby_dopravy: Mapped[list["ZpusobDopravy"]] = relationship(back_populates="dopravce")


class ZpusobDopravy(Base):
    __tablename__ = "zpusob_dopravy"
    __table_args__ = (
        Index("idx_zpusob_dopravy_dopravce", "dopravce_id"),
    )

    doprava_id: Mapped[int] = mapped_column(SmallIntUnsigned, primary_key=True, autoincrement=True)
    dopravce_id: Mapped[int] = mapped_column(
        SmallIntUnsigned,
        ForeignKey("dopravce.dopravce_id", ondelete="RESTRICT", onupdate="CASCADE"),
    )
    nazev: Mapped[str] = mapped_column(String(80))
    cena: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    odhad_dni: Mapped[int] = mapped_column(TinyIntUnsigned)
    sledovani: Mapped[int] = mapped_column(TinyInt, server_default=text("'0'"))
    dobirka: Mapped[int] = mapped_column(TinyInt, server_default=text("'0'"))

    dopravce: Mapped[Dopravce] = relationship(back_populates="zpusoby_dopravy")
    objednavky: Mapped[list["Objednavka"]] = relationship(back_populates="doprava")


class Parfem(Base):
    __tablename__ = "parfem"
    __table_args__ = (
        Index("idx_parfem_znacka", "znacka_id"),
        Index("idx_parfem_kategorie", "kategorie_id"),
    )

    parfem_id: Mapped[int] = mapped_column(IntUnsigned, primary_key=True, autoincrement=True)
    znacka_id: Mapped[int] = mapped_column(
        SmallIntUnsigned,
        ForeignKey("znacka.znacka_id", ondelete="RESTRICT", onupdate="CASCADE"),
    )
    kategorie_id: Mapped[int] = mapped_column(
        SmallIntUnsigned,
        ForeignKey("kategorie.kategorie_id", ondelete="RESTRICT", onupdate="CASCADE"),
    )
    nazev: Mapped[str] = mapped_column(String(120))
    koncentrace: Mapped[Koncentrace] = mapped_column(Enum(Koncentrace, name="koncentrace"))
    objem_ml: Mapped[Decimal] = mapped_column(Numeric(5, 1))
    cena: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    skladem: Mapped[int] = mapped_column(SmallIntUnsigned, server_default=text("'0'"))
    hodnoceni: Mapped[Optional[Decimal]] = mapped_column(Numeric(3, 2))
    popis: Mapped[Optional[str]] = mapped_column(Text)

    znacka: Mapped[Znacka] = relationship(back_populates="parfemy")
    kategorie: Mapped[Kategorie] = relationship(back_populates="parfemy")
    polozky: Mapped[list["PolozkaObjednavky"]] = relationship(back_populates="parfem")


class LimitPozadavku(Base):
    __tablename__ = "limit_pozadavku"

    klic: Mapped[str] = mapped_column(String(64), primary_key=True)
    do: Mapped[datetime] = mapped_column(DateTime, index=True)
    pocet: Mapped[int] = mapped_column(Integer)


class EmailUdalost(Base):
    """Fronta obsahuje pouze odkazy na data a audit, nikdy obsah zprávy."""
    __tablename__ = "email_udalost"
    __table_args__ = (
        UniqueConstraint("objednavka_id", "druh", name="uq_email_objednavka_druh"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    druh: Mapped[str] = mapped_column(String(40))
    rezim: Mapped[str] = mapped_column(String(10))
    uzivatel_id: Mapped[Optional[int]] = mapped_column(IntUnsigned, index=True)
    spravce_id: Mapped[Optional[int]] = mapped_column(IntUnsigned)
    objednavka_id: Mapped[Optional[int]] = mapped_column(BigIntUnsigned)
    vytvoreno: Mapped[datetime] = mapped_column(DateTime)
    dalsi_pokus: Mapped[Optional[datetime]] = mapped_column(DateTime, index=True)
    pokusy: Mapped[int] = mapped_column(Integer, default=0)
    doruceno: Mapped[Optional[datetime]] = mapped_column(DateTime)
    otisk: Mapped[Optional[str]] = mapped_column(String(64), unique=True)
    zruseno: Mapped[Optional[datetime]] = mapped_column(DateTime)


class KosikHosta(Base):
    __tablename__ = "kosik_hosta"

    otisk: Mapped[str] = mapped_column(String(64), primary_key=True)
    obsah: Mapped[dict[str, int]] = mapped_column(JSON)
    platnost: Mapped[datetime] = mapped_column(DateTime, index=True)


class Objednavka(Base):
    nakup: Mapped[Optional[dict]] = mapped_column(JSON(none_as_null=True))
    __tablename__ = "objednavka"
    __table_args__ = (
        Index("idx_objednavka_doprava", "doprava_id"),
        Index("idx_objednavka_zakaznik", "zakaznik_id"),
    )

    objednavka_id: Mapped[int] = mapped_column(BigIntUnsigned, primary_key=True, autoincrement=True)
    zakaznik_id: Mapped[int] = mapped_column(
        IntUnsigned,
        ForeignKey("zakaznik.zakaznik_id", ondelete="RESTRICT", onupdate="CASCADE"),
    )
    doprava_id: Mapped[int] = mapped_column(
        SmallIntUnsigned,
        ForeignKey("zpusob_dopravy.doprava_id", ondelete="RESTRICT", onupdate="CASCADE"),
    )
    vytvoreno: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    stav: Mapped[StavObjednavky] = mapped_column(
        Enum(StavObjednavky, name="stav_objednavky"),
        default=StavObjednavky.nova,
        server_default=text("'nova'"),
    )
    celkova_cena: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    tracking_kod: Mapped[Optional[str]] = mapped_column(String(40))
    dorucovaci_ulice: Mapped[str] = mapped_column(String(120))
    dorucovaci_mesto: Mapped[str] = mapped_column(String(80))
    dorucovaci_psc: Mapped[str] = mapped_column(String(10))
    dorucovaci_zeme: Mapped[str] = mapped_column(char_type(2), server_default=text("'CZ'"))
    poznamka: Mapped[Optional[str]] = mapped_column(Text)
    # Fáze 2 – historická cena dopravy zachycená při vytvoření objednávky
    # (aby změna ceníku dopravce nikdy nepřepsala minulost) a klíč proti
    # duplicitnímu odeslání checkoutu.
    cena_dopravy: Mapped[Decimal] = mapped_column(Numeric(10, 2), server_default=text("'0.00'"))
    idempotency_klic: Mapped[Optional[str]] = mapped_column(String(36), unique=True)

    zakaznik: Mapped[Zakaznik] = relationship(back_populates="objednavky")
    doprava: Mapped[ZpusobDopravy] = relationship(back_populates="objednavky")
    polozky: Mapped[list["PolozkaObjednavky"]] = relationship(
        back_populates="objednavka",
        cascade="all, delete-orphan",
        order_by="PolozkaObjednavky.polozka_id",
    )
    platba: Mapped[Optional["Platba"]] = relationship(
        back_populates="objednavka", uselist=False
    )
    historie: Mapped[list["HistorieObjednavky"]] = relationship(
        back_populates="objednavka",
        cascade="all, delete-orphan",
        order_by="HistorieObjednavky.historie_id",
    )


class PolozkaObjednavky(Base):
    __tablename__ = "polozka_objednavky"

    polozka_id: Mapped[int] = mapped_column(BigIntUnsigned, primary_key=True, autoincrement=True)
    objednavka_id: Mapped[int] = mapped_column(
        BigIntUnsigned,
        ForeignKey("objednavka.objednavka_id", ondelete="CASCADE", onupdate="CASCADE"),
    )
    parfem_id: Mapped[int] = mapped_column(
        IntUnsigned,
        ForeignKey("parfem.parfem_id", ondelete="RESTRICT", onupdate="CASCADE"),
    )
    pocet: Mapped[int] = mapped_column(SmallIntUnsigned)
    cena_za_kus: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    sleva_procent: Mapped[Decimal] = mapped_column(Numeric(5, 2), server_default=text("'0.00'"))

    __table_args__ = (
        Index("idx_polozka_objednavky_objednavka", "objednavka_id"),
        Index("idx_polozka_objednavky_parfem", "parfem_id"),
        UniqueConstraint(
            "objednavka_id", "parfem_id", name="uq_polozka_objednavky_objednavka_parfem"
        ),
    )

    objednavka: Mapped[Objednavka] = relationship(back_populates="polozky")
    parfem: Mapped[Parfem] = relationship(back_populates="polozky")


class Platba(Base):
    __tablename__ = "platba"

    platba_id: Mapped[int] = mapped_column(BigIntUnsigned, primary_key=True, autoincrement=True)
    objednavka_id: Mapped[int] = mapped_column(
        BigIntUnsigned,
        ForeignKey("objednavka.objednavka_id", ondelete="CASCADE", onupdate="CASCADE"),
        unique=True,  # dump: uq_platba_objednavka -> max jedna platba na objednávku
    )
    metoda: Mapped[MetodaPlatby] = mapped_column(Enum(MetodaPlatby, name="metoda"))
    castka: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    stav: Mapped[StavPlatby] = mapped_column(
        Enum(StavPlatby, name="stav_platby"),
        default=StavPlatby.cekajici,
        server_default=text("'cekajici'"),
    )
    datum_platby: Mapped[Optional[datetime]] = mapped_column(DateTime)
    transakce: Mapped[Optional[str]] = mapped_column(String(100), unique=True)

    objednavka: Mapped[Objednavka] = relationship(back_populates="platba")


# ============================================================================
# Fáze 2 – účty, košík, skladový ledger a historie objednávek.
# Vznikají Alembic migracemi 0002/0003 (viz backend/alembic/versions).
# ============================================================================


class Uzivatel(Base):
    """Uživatelský účet. Heslo je VŽDY jen Argon2id hash – jamais plaintext."""

    __tablename__ = "uzivatel"

    uzivatel_id: Mapped[int] = mapped_column(IntUnsigned, primary_key=True, autoincrement=True)
    zakaznik_id: Mapped[int] = mapped_column(
        IntUnsigned,
        ForeignKey("zakaznik.zakaznik_id", ondelete="RESTRICT", onupdate="CASCADE"),
        unique=True,  # jeden účet = jeden zákaznický profil
    )
    email: Mapped[str] = mapped_column(String(120), unique=True)
    heslo_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[UzivatelRole] = mapped_column(
        Enum(UzivatelRole, name="uzivatel_role"),
        default=UzivatelRole.zakaznik,
        server_default=text("'zakaznik'"),
    )
    aktivni: Mapped[int] = mapped_column(TinyInt, server_default=text("'1'"))
    vytvoreno: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    posledni_prihlaseni: Mapped[Optional[datetime]] = mapped_column(DateTime)

    zakaznik: Mapped[Zakaznik] = relationship()
    kosik: Mapped[Optional["Kosik"]] = relationship(
        back_populates="uzivatel", uselist=False, cascade="all, delete-orphan"
    )


class Kosik(Base):
    """Trvalý nákupní košík – jeden na uživatele, přežije reload i logout."""

    __tablename__ = "kosik"

    kosik_id: Mapped[int] = mapped_column(IntUnsigned, primary_key=True, autoincrement=True)
    uzivatel_id: Mapped[int] = mapped_column(
        IntUnsigned,
        ForeignKey("uzivatel.uzivatel_id", ondelete="CASCADE", onupdate="CASCADE"),
        unique=True,
    )
    posledni_zmena: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), server_onupdate=func.now()
    )

    uzivatel: Mapped[Uzivatel] = relationship(back_populates="kosik")
    polozky: Mapped[list["PolozkaKosiku"]] = relationship(
        back_populates="kosik", cascade="all, delete-orphan", lazy="selectin"
    )


class PolozkaKosiku(Base):
    """Položka košíku – jeden parfém NESMÍ být ve více řádcích (UNIQUE)."""

    __tablename__ = "polozka_kosiku"

    polozka_kosiku_id: Mapped[int] = mapped_column(BigIntUnsigned, primary_key=True, autoincrement=True)
    kosik_id: Mapped[int] = mapped_column(
        IntUnsigned,
        ForeignKey("kosik.kosik_id", ondelete="CASCADE", onupdate="CASCADE"),
    )
    parfem_id: Mapped[int] = mapped_column(
        IntUnsigned,
        ForeignKey("parfem.parfem_id", ondelete="CASCADE", onupdate="CASCADE"),
    )
    pocet: Mapped[int] = mapped_column(SmallIntUnsigned)

    __table_args__ = (
        UniqueConstraint("kosik_id", "parfem_id", name="uq_polozka_kosiku_kosik_parfem"),
    )

    kosik: Mapped[Kosik] = relationship(back_populates="polozky")
    parfem: Mapped[Parfem] = relationship()


class SkladovyPohyb(Base):
    """Ledger zásob – každý prodej/příjem/vrácení/korekce má svůj záznam.

    `zmena` je podepsaná (prodej ⇒ záporná), `stav_po` je zásoba po zápisu.
    Sloupec `parfem.skladem` se pak chová jako aktuální součet ledgeru.
    """

    __tablename__ = "skladovy_pohyb"
    __table_args__ = (
        Index("ix_skladovy_pohyb_parfem_vytvoreno", "parfem_id", "vytvoreno"),
    )

    pohyb_id: Mapped[int] = mapped_column(BigIntUnsigned, primary_key=True, autoincrement=True)
    parfem_id: Mapped[int] = mapped_column(
        IntUnsigned,
        ForeignKey("parfem.parfem_id", ondelete="RESTRICT", onupdate="CASCADE"),
    )
    objednavka_id: Mapped[Optional[int]] = mapped_column(
        BigIntUnsigned,
        ForeignKey("objednavka.objednavka_id", ondelete="RESTRICT", onupdate="CASCADE"),
    )
    typ: Mapped[TypPohybu] = mapped_column(Enum(TypPohybu, name="typ_pohybu"))
    zmena: Mapped[int] = mapped_column(Integer)
    stav_po: Mapped[int] = mapped_column(Integer)
    uzivatel_id: Mapped[Optional[int]] = mapped_column(
        IntUnsigned,
        ForeignKey("uzivatel.uzivatel_id", ondelete="SET NULL", onupdate="CASCADE"),
    )
    poznamka: Mapped[Optional[str]] = mapped_column(String(255))
    vytvoreno: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    parfem: Mapped[Parfem] = relationship()


class HistorieObjednavky(Base):
    """Audit každého přechodu stavu objednávky – kdo, kdy, z čeho na co."""

    __tablename__ = "historie_objednavky"
    __table_args__ = (
        Index("ix_historie_objednavky_objednavka_cas", "objednavka_id", "cas"),
    )

    historie_id: Mapped[int] = mapped_column(BigIntUnsigned, primary_key=True, autoincrement=True)
    objednavka_id: Mapped[int] = mapped_column(
        BigIntUnsigned,
        ForeignKey("objednavka.objednavka_id", ondelete="CASCADE", onupdate="CASCADE"),
    )
    # první řádek má `stav_od = NULL` – objednávka právě vznikla do `stav_do`.
    stav_od: Mapped[Optional[StavObjednavky]] = mapped_column(
        Enum(StavObjednavky, name="stav_objednavky"), nullable=True
    )
    stav_do: Mapped[StavObjednavky] = mapped_column(Enum(StavObjednavky, name="stav_objednavky"))
    uzivatel_id: Mapped[Optional[int]] = mapped_column(
        IntUnsigned,
        ForeignKey("uzivatel.uzivatel_id", ondelete="SET NULL", onupdate="CASCADE"),
    )
    cas: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    poznamka: Mapped[Optional[str]] = mapped_column(String(255))

    objednavka: Mapped[Objednavka] = relationship(back_populates="historie")
