"""Vykreslení českých multipart zpráv a oddělené doručení z fronty."""
import logging
import re
import secrets
import smtplib
import ssl
from datetime import timedelta
from email.headerregistry import Address
from email.message import EmailMessage
from email.utils import formatdate
from html import escape
from pathlib import Path

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .config import get_settings
from .db import SessionLocal
from .models import EmailUdalost, Objednavka, Uzivatel, UzivatelRole
from .outbox import OBNOVA, PLATNOST, otisk
from .timeutil import utc_now_naive

SABLONY = Path(__file__).resolve().parents[2] / "emails"
DRUHY = {"potvrzeni-registrace", "zmena-hesla", OBNOVA, "prijeti-objednavky",
         "potvrzeni-demonstracni-platby", "storno-objednavky", "odeslani-objednavky"}
LOG = logging.getLogger("eshop.mail")
POKUSY = 5


def _sablona(druh, pripona, data, polozky):
    if druh not in DRUHY:
        raise ValueError("Neznámá šablona.")
    html = pripona == "html"
    obsah = (SABLONY / f"{druh}.{pripona}").read_text(encoding="utf-8")
    blok = (r"<!-- BEGIN POLOZKY -->(.*?)<!-- END POLOZKY -->" if html
            else r"# BEGIN POLOZKY(.*?)# END POLOZKY")

    def dosad(text, hodnoty):
        def hodnota(match):
            value = str(hodnoty[match[1]])
            return escape(value) if html else value
        return re.sub(r"{{\s*([a-z_]+)\s*}}", hodnota, text)

    # Dosazujeme právě jednou, včetně poznámek či názvů obsahujících {{ ... }}.
    casti = re.split(blok, obsah, flags=re.S)
    if len(casti) == 1:
        return dosad(obsah, data)
    pred, vzor, za = casti
    return dosad(pred, data) + "".join(dosad(vzor, p) for p in polozky) + dosad(za, data)


def _kc(cena):
    return f"{cena:,.2f}".replace(",", " ").replace(".", ",") + " Kč"


def _datum(cas):
    return cas.strftime("%d. %m. %Y v %H:%M UTC")


def _objednavka(o: Objednavka, data, url):
    kontakt = (o.nakup or {}).get("kontakt")
    if not kontakt:
        # Historické objednávky bez uloženého kontaktu nesměrujeme na dnešní adresu.
        return None, []
    cesta = "/host" if "pristup" in o.nakup else ""
    polozky = [dict(pocet=p.pocet, nazev=p.parfem.nazev, cena_ks=_kc(p.cena_za_kus),
                    soucet=_kc(p.pocet * p.cena_za_kus * (1 - p.sleva_procent / 100)))
               for p in o.polozky]
    metoda = {"platebni_karta": "Platební karta", "bankovni_prevod": "Bankovní převod",
              "dobirka": "Dobírka", "hotovost": "Hotovost"}[o.platba.metoda]
    dni = o.doprava.odhad_dni
    jednotka = "den" if dni == 1 else "dny" if 2 <= dni <= 4 else "dní"
    data.update(
        cislo_objednavky=o.objednavka_id, datum=_datum(o.vytvoreno),
        odkaz_detail=f"{url}{cesta}/objednavka/{o.objednavka_id}",
        jmeno_prijmeni=f"{kontakt['jmeno']} {kontakt['prijmeni']}",
        ulice=o.dorucovaci_ulice, psc_mesto=f"{o.dorucovaci_psc} {o.dorucovaci_mesto}",
        zeme=o.dorucovaci_zeme, poznamka=o.poznamka or "bez poznámky",
        cena_zbozi=_kc(o.celkova_cena - o.cena_dopravy), cena_dopravy=_kc(o.cena_dopravy),
        celkova_cena=_kc(o.celkova_cena), castka=_kc(o.platba.castka),
        doprava_nazev=o.doprava.nazev, dopravce_nazev=o.doprava.dopravce.nazev,
        odhad_dodani=f"{dni} {jednotka}", sledovaci_cislo=o.tracking_kod or "neuvedeno",
        metoda_popis=metoda, platba_metoda=metoda, pocet_vracene_polozky=f"{sum(p.pocet for p in o.polozky)} ks",
        dovod_storna="zrušení objednávky v rámci školního dema",
        stav_platby_text="vrácena" if o.platba.stav == "vracena" else "neuhrazena",
    )
    return kontakt["email"], polozky


def _zprava(db, udalost, kod):
    settings = get_settings()
    url = settings.public_url
    cas = _datum(udalost.vytvoreno)
    data = dict(odkaz_katalog=url + "/", odkaz_ucet=url + "/ucet",
                datum_registrace=cas, datum_zadosti=cas, datum_zmeny=cas,
                datum_platby=cas, datum_storna=cas, datum_odeslani=cas)
    polozky = []
    if udalost.objednavka_id:
        email, polozky = _objednavka(db.get(Objednavka, udalost.objednavka_id), data, url)
        if not email:
            return None
    else:
        user = db.get(Uzivatel, udalost.uzivatel_id) if udalost.uzivatel_id else None
        if not user:
            return None
        email = data["email"] = user.email
        if udalost.druh == OBNOVA:
            if (user.role != UzivatelRole.zakaznik or not user.aktivni or not user.zakaznik.aktivni
                    or udalost.vytvoreno + PLATNOST <= utc_now_naive()):
                return None
            data["odkaz_obnova"] = f"{url}/nove-heslo#{kod}"
    text = _sablona(udalost.druh, "txt", data, polozky)
    predmet, _, telo = text.split("\n", 2)
    msg = EmailMessage()
    msg["From"] = Address(addr_spec=settings.mail_from)
    msg["To"] = Address(addr_spec=email)
    msg["Date"] = formatdate(localtime=False)
    msg["Message-ID"] = f"<{udalost.id}@{msg['From'].addresses[0].domain}>"
    msg["Subject"] = predmet.removeprefix("PREDMET: ")
    msg.set_content(telo.strip(), charset="utf-8")
    msg.add_alternative(_sablona(udalost.druh, "html", data, polozky), subtype="html", charset="utf-8")
    return msg


def _smtp(msg):
    s = get_settings()
    with smtplib.SMTP_SSL(s.smtp_host, s.smtp_port, timeout=10,
                          context=ssl.create_default_context()) as server:
        server.login(s.smtp_user, s.smtp_password)
        server.send_message(msg)


def zpracuj(db: Session, schranka: list[EmailMessage] | None = None) -> bool:
    """Jeden pokus ve vlastní relaci. Lokální zprávy smí pouze do paměti testu."""
    s = get_settings()
    if s.mail_mode == "disabled":
        return False
    s.over_postu()
    lokalni = s.mail_mode in ("test", "local")
    if lokalni != (schranka is not None):
        raise RuntimeError("Nesprávné nastavení zachycení zpráv.")
    now = utc_now_naive()
    event = db.scalar(select(EmailUdalost).where(
        EmailUdalost.rezim == s.mail_mode, EmailUdalost.dalsi_pokus <= now,
        EmailUdalost.pokusy < POKUSY
    ).order_by(EmailUdalost.dalsi_pokus, EmailUdalost.vytvoreno, EmailUdalost.id)
        .limit(1).with_for_update(skip_locked=True).execution_options(populate_existing=True))
    if not event:
        db.rollback()
        return False

    event.pokusy += 1
    eid, pokus = event.id, event.pokusy
    # Pronájem přežije pád procesu. Další pokus vygeneruje nový údaj.
    event.dalsi_pokus = now + timedelta(minutes=5) if pokus < POKUSY else None
    kod = None
    if event.druh == OBNOVA:
        kod = secrets.token_urlsafe(32)
        event.otisk = otisk(kod)
    db.commit()

    hodnoty = dict(dalsi_pokus=None)
    try:
        msg = _zprava(db, event, kod)
        db.commit()  # během síťového I/O nedržíme spojení ani zámek
        if msg is None:
            hodnoty.update(zruseno=now, otisk=None)
        else:
            if lokalni:
                schranka.append(msg)
            else:
                _smtp(msg)
            hodnoty.update(doruceno=utc_now_naive())
    except Exception as exc:
        db.rollback()
        LOG.warning("Doručení selhalo (%s), pokus %d", type(exc).__name__, pokus)
        hodnoty.update(otisk=None)
        if pokus < POKUSY:
            hodnoty.update(dalsi_pokus=utc_now_naive() + timedelta(minutes=2 ** (pokus - 1)))
    db.execute(update(EmailUdalost).where(
        EmailUdalost.id == eid, EmailUdalost.pokusy == pokus, EmailUdalost.zruseno.is_(None)
    ).values(**hodnoty))
    db.commit()
    return True


if __name__ == "__main__":
    if get_settings().mail_mode != "smtp":
        raise SystemExit("Síťové doručování je vypnuté.")
    with SessionLocal() as session:
        for _ in range(100):
            if not zpracuj(session):
                break
