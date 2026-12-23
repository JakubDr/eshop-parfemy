/**
 * Klientská validace formulářů – zrcadlí pravidla backendu
 * (app/validation.py + app/schemas.py), aby uživatel dostal česky
 * okamžitou zpětnou vazbu ještě před odesláním.
 *
 * Autoritou zůstává backend: toto je jen „early-warning“ vrstva, backend
 * validaci stejně provede znovu a vždy rozhoduje.
 *
 * Rozlišujeme FORMÁLNÍ tvar od OVĚŘENÍ EXISTENCE – PSČ kontrolujeme jen
 * podle vzoru země, nikdy nepředstíráme, že jsme ho ověřili v rejstříku.
 */
import { ApiError } from "./api";

/** Klíče = jména polí formuláře; hodnota = česká hláška nebo null. */
export type ChybyPoli = Record<string, string>;

const EMAIL_REGEXP = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Země s pětimístným PSČ ve formátu „XXX XX“ (shodné s backendem). */
export const ZEME_PSC_PETIMISTNE = new Set(["CZ", "SK"]);

export function chybaEmail(hodnota: string): string | null {
  const v = hodnota.trim();
  if (!v) return "Zadejte e-mail.";
  if (!EMAIL_REGEXP.test(v)) return "Zadejte platný e-mail ve tvaru jmeno@domena.cz.";
  if (/[\p{Cc}\p{Cf}]/u.test(v)) return "Odstraňte neviditelné řídicí znaky.";
  if (Array.from(v).length > 120) return "E-mail může mít nejvýše 120 znaků.";
  return null;
}

/** Zrcadlí `RegisterRequest._silne_heslo` + min_length=10 z backendu. */
export function chybyHeslo(hodnota: string): string | null {
  if (!hodnota) return "Zadejte heslo.";
  const chyby: string[] = [];
  if (hodnota.length < 10) chyby.push("nejméně 10 znaků");
  if (hodnota.length > 128) chyby.push("nejvýše 128 znaků");
  if (!/\p{L}/u.test(hodnota)) chyby.push("alespoň jedno písmeno");
  if (!/\p{Nd}/u.test(hodnota)) chyby.push("alespoň jednu číslici");
  if (chyby.length === 0) return null;
  return `Heslo nesplňuje požadavky: ${chyby.join(", ")}.`;
}

const JMENO_ZAKAZANE = /[^\p{L}\p{M}\s\-'’.]/u;

/**
 * Jméno/příjmení – oříznutí, 2–50 znaků, povinné písmeno. Diakritika,
 * pomlčky, apostrofy i více částí jména jsou legitimní; číslice a symboly
 * kromě mezery, pomlčky, apostrofu a tečky jméno nemůže obsahovat.
 */
export function chybaJmeno(hodnota: string, label: string): string | null {
  const v = normalizujMezery(hodnota);
  if (!v) return `Zadejte ${label.toLowerCase()}.`;
  if (Array.from(v).length < 2) return `${label} musí mít alespoň 2 znaky.`;
  if (/[\p{Cc}\p{Cf}]/u.test(v)) return "Odstraňte neviditelné řídicí znaky.";
  if (Array.from(v).length > 50) return `${label} může mít nejvýše 50 znaků.`;
  if (!/\p{L}/u.test(v)) return `${label} musí obsahovat alespoň jedno písmeno.`;
  if (JMENO_ZAKAZANE.test(v)) {
    return `${label} může obsahovat jen písmena (i s diakritikou), mezery, pomlčky, apostrofy a tečky.`;
  }
  return null;
}

const TEL_POVOLENE = /^\+?(?:[0-9]|\([0-9]+\))(?:[ .\/\-]?(?:[0-9]|\([0-9]+\)))*$/;

/**
 * Telefon (volitelné pole): prázdné prochází. Písmena zamítáme, povolené
 * jsou číslice + volitelné + na začátku a rozpis mezerou/pomlčkou.
 * Pět až patnáct číslic odpovídá standardu E.164; explicitní předvolba
 * +420 musí sedět na české devítimístné číslo.
 */
export function chybaTelefon(hodnota: string): string | null {
  const v = normalizujMezery(hodnota);
  if (!v) return null; // pole je volitelné
  if (v.length > 20) return "Telefon může mít nejvýše 20 znaků včetně mezer.";
  if (v.includes("+", 1)) return "Symbol + může telefonní číslo obsahovat jen na začátku.";
  if (!TEL_POVOLENE.test(v)) {
    return "Telefon může obsahovat jen číslice (volitelné + na začátku), mezery, pomlčky, závorky, tečku nebo lomítko.";
  }
  const cislice = v.replace(/\D/g, "");
  if (cislice.length < 5) return "Telefonní číslo je příliš krátké – zadejte alespoň 5 číslic.";
  if (cislice.length > 15) {
    return "Telefonní číslo je příliš dlouhé – mezinárodní standard připouští nejvýše 15 číslic.";
  }
  if (v.startsWith("+") && cislice.startsWith("420") && cislice.length !== 12) {
    return "České číslo s předvolbou +420 má mít 9 číslic za předvolbou (celkem 12), např. +420 600 123 456.";
  }
  return null;
}

/** Srazí vnitřní mezery na jednu a ořízne okrajové – pro uložení i kontrolu. */
export function normalizujMezery(hodnota: string): string {
  return hodnota.replace(/\s+/g, " ").trim();
}

/** Odstraní všechny mezery uvnitř PSČ (`123 45` → `12345`). */
export function normalizujPsc(hodnota: string): string {
  return hodnota.replace(/\s+/g, "").trim();
}

/**
 * Formální platnost PSČ podle země (zrcadlí `chyba_psc` z backendu).
 * Existenci PSČ v rejstříku neověřujeme – datový zdroj nemáme a nikdy
 * nic takového nepředstíráme.
 */
export function chybaPsc(hodnota: string, zeme: string): string | null {
  const kod = zeme.trim().toUpperCase();
  if (!kod) return "Zadejte kód země (např. CZ).";
  if (kod.length !== 2 || !/^[A-Z]+$/.test(kod)) {
    return "Zadejte dvoupísmenný kód země (např. CZ, SK, DE).";
  }
  const kodPsc = normalizujPsc(hodnota);
  if (!kodPsc) return "Zadejte poštovní směrovací číslo.";
  if (ZEME_PSC_PETIMISTNE.has(kod)) {
    if (!/^[0-9]+$/.test(kodPsc)) {
      return `PSČ pro ${kod} musí být číslice – písmena v PSČ nepoužívejte.`;
    }
    if (kodPsc.length !== 5) {
      return `PSČ pro ${kod} musí mít přesně 5 číslic (např. 12345 nebo 123 45).`;
    }
    return null;
  }
  if (kodPsc.length < 2) return "PSČ musí mít alespoň 2 znaky.";
  if (kodPsc.length > 10) return "PSČ může mít pro tuto zemi nejvýše 10 znaků.";
  if (!/^[0-9A-Za-z]+(?:-[0-9A-Za-z]+)*$/.test(kodPsc)) {
    return "PSČ pro tuto zemi může obsahovat jen číslice, písmena a spojovníky mezi nimi.";
  }
  if (kod === "PL" && !/^[0-9]{2}-[0-9]{3}$/.test(kodPsc)) return "Zadejte polské PSČ ve tvaru 00-000.";
  if (kod === "DE" && !/^[0-9]{5}$/.test(kodPsc)) return "PSČ pro DE musí mít přesně 5 číslic.";
  if (kod === "AT" && !/^[0-9]{4}$/.test(kodPsc)) return "PSČ pro AT musí mít přesně 4 číslice.";
  return null;
}

/** Ulice / adresní řádek (max 120) – obce bez ulice i čísla jako 125/7 jsou legitimní. */
export function chybaAdresniRadek(hodnota: string, label: string): string | null {
  const v = normalizujMezery(hodnota);
  if (!v) return "Zadejte ulici a číslo popisné.";
  if (/[\p{Cc}\p{Cf}]/u.test(v)) return "Odstraňte neviditelné řídicí znaky.";
  if (Array.from(v).length > 120) return `${label} může mít nejvýše 120 znaků.`;
  if (!/[\p{L}\p{N}]/u.test(v)) return `${label} musí obsahovat alespoň jedno písmeno nebo číslici.`;
  if (!/[0-9]/.test(v)) return "Doplňte číslo domu.";
  return null;
}

/** Město (max 80) – musí obsahovat písmeno, samotná čísla městem nejsou. */
export function chybaMesto(hodnota: string): string | null {
  const v = normalizujMezery(hodnota);
  if (!v) return "Zadejte město.";
  if (Array.from(v).length < 2) return "Město musí mít alespoň 2 znaky.";
  if (/[\p{Cc}\p{Cf}]/u.test(v)) return "Odstraňte neviditelné řídicí znaky.";
  if (Array.from(v).length > 80) return "Město může mít nejvýše 80 znaků.";
  if (!/\p{L}/u.test(v)) return "Město musí obsahovat alespoň jedno písmeno.";
  return null;
}

export interface FormularRegistrace {
  jmeno: string;
  prijmeni: string;
  email: string;
  heslo: string;
  telefon: string;
}

export function validujRegistraci(f: FormularRegistrace): ChybyPoli {
  const chyby: ChybyPoli = {};
  const jmeno = chybaJmeno(f.jmeno, "Jméno");
  if (jmeno) chyby.jmeno = jmeno;
  const prijmeni = chybaJmeno(f.prijmeni, "Příjmení");
  if (prijmeni) chyby.prijmeni = prijmeni;
  const email = chybaEmail(f.email);
  if (email) chyby.email = email;
  const heslo = chybyHeslo(f.heslo);
  if (heslo) chyby.heslo = heslo;
  const telefon = chybaTelefon(f.telefon);
  if (telefon) chyby.telefon = telefon;
  return chyby;
}

export function validujPrihlaseni(f: { email: string; heslo: string }): ChybyPoli {
  const chyby: ChybyPoli = {};
  const email = chybaEmail(f.email);
  if (email) chyby.email = email;
  if (!f.heslo) chyby.heslo = "Zadejte heslo.";
  return chyby;
}

export interface FormularAdresa {
  ulice: string;
  mesto: string;
  psc: string;
  zeme: string;
}

/**
 * Zrcadlí `OrderCreateRequest` + sdílená pravidla (fáze 8A): PSČ podle
 * země, ulice NEvyžaduje název ulice (stačí č.p.), město musí mít písmeno.
 */
export function validujAdresu(f: FormularAdresa): ChybyPoli {
  const chyby: ChybyPoli = {};
  const ulice = chybaAdresniRadek(f.ulice, "Ulice a číslo popisné");
  if (ulice) chyby.ulice = ulice;
  const mesto = chybaMesto(f.mesto);
  if (mesto) chyby.mesto = mesto;
  const psc = chybaPsc(f.psc, f.zeme);
  if (psc) chyby.psc = psc;
  const zeme = f.zeme.trim().toUpperCase();
  if (!zeme) chyby.zeme = "Zadejte kód země (např. CZ).";
  else if (!/^[A-Z]{2}$/.test(zeme)) chyby.zeme = "Zadejte dvoupísmenný kód země (např. CZ, SK, DE).";
  if (chyby.zeme) delete chyby.psc;
  return chyby;
}

/**
 * Přemapuje 422 od backendu (detail = pole objektů s `loc` a `msg`) na chyby
 * po jednotlivých polích. Anglické texty pydanticu nikdy nepropadnou uživateli
 * – buď je máme česky předpřeložené, nebo je nahradí obecná česká hláška.
 */
export function chybyZValidace(err: unknown): ChybyPoli | null {
  if (!(err instanceof ApiError) || err.status !== 422 || !Array.isArray(err.detail)) return null;
  const chyby: ChybyPoli = {};
  const obecne: string[] = [];
  for (const item of err.detail as { loc?: unknown; msg?: unknown }[]) {
    const loc = Array.isArray(item.loc) ? item.loc : [];
    const klic = [...loc].reverse().find((l) => typeof l === "string") as string | undefined;
    const text = preloz422(typeof item.msg === "string" ? item.msg : "");
    if (klic) chyby[klic] ??= text;
    else obecne.push(text);
  }
  if (obecne.length) chyby[""] = obecne.length === 1 ? obecne[0] : "Zkontrolujte zadaná data.";
  return chyby;
}

/** Klíče backendu (`dorucovaci_ulice`…) → klíče našeho formuláře (`ulice`…). */
const ADRESA_KLICE: Record<string, keyof FormularAdresa> = {
  dorucovaci_ulice: "ulice",
  dorucovaci_mesto: "mesto",
  dorucovaci_psc: "psc",
  dorucovaci_zeme: "zeme",
};

export function chybyZAdresy(err: unknown): ChybyPoli | null {
  const vse = chybyZValidace(err);
  if (!vse) return null;
  const vysledek: ChybyPoli = {};
  for (const [klic, text] of Object.entries(vse)) {
    const nas = ADRESA_KLICE[klic];
    if (nas) vysledek[nas] = text;
    else if (["jmeno", "prijmeni", "telefon", "email"].includes(klic))
      vysledek[klic] = klic === "email" ? "Zadejte platnou e-mailovou adresu." : text;
    else if (klic === "") vysledek[""] = text;
  }
  return vysledek;
}

function preloz422(msg: string): string {
  if (msg.toLowerCase().startsWith("value error, ")) return msg.slice(13); // hláška je už česky z backendu
  const m = msg.toLowerCase();
  if (m.includes("min_length") || m.includes("at least")) return "Zadáno příliš málo znaků.";
  if (m.includes("max_length") || m.includes("at most")) return "Zadáno příliš mnoho znaků.";
  if (m.includes("email")) return "Zadejte platný e-mail ve tvaru jmeno@domena.cz.";
  if (m.includes("missing") || m.includes("required")) return "Toto pole je povinné.";
  if (m.includes("pattern")) return "Zadaný tvar neodpovídá požadovanému formátu.";
  return "Zkontrolujte zadanou hodnotu.";
}
