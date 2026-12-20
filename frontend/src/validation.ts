/**
 * Klientská validace formulářů – zrcadlí pravidla backendu (app/schemas.py),
 * aby uživatel dostal česky okamžitou zpětnou vazbu ještě před odesláním.
 * Autoritou zůstává backend: toto je jen „early-warning“ vrstva, backend
 * validaci stejně provede znovu a vždy rozhoduje.
 */
import { ApiError } from "./api";

/** Klíče = jména polí formuláře; hodnota = česká hláška nebo null. */
export type ChybyPoli = Record<string, string>;

const EMAIL_REGEXP = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function chybaEmail(hodnota: string): string | null {
  const v = hodnota.trim();
  if (!v) return "Zadejte e-mail.";
  if (!EMAIL_REGEXP.test(v)) return "Zadejte platný e-mail ve tvaru jmeno@domena.cz.";
  if (v.length > 120) return "E-mail může mít nejvýše 120 znaků.";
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

export function chybaJmeno(hodnota: string, label: string): string | null {
  const v = hodnota.trim();
  if (!v) return `Zadejte ${label.toLowerCase()}.`;
  if (v.length < 2) return `${label} musí mít alespoň 2 znaky.`;
  if (v.length > 50) return `${label} může mít nejvýše 50 znaků.`;
  return null;
}

export function chybaTelefon(hodnota: string): string | null {
  const v = hodnota.trim();
  if (!v) return null; // pole je volitelné
  if (v.length > 20) return "Telefon může mít nejvýše 20 znaků.";
  if (!/^\+?[\d\s\-()]{5,}$/.test(v)) return "Zadejte telefonní číslo ve tvaru +420 600 123 456.";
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

/** Zrcadlí `OrderCreateRequest` – délky polí + vzor země. */
export function validujAdresu(f: FormularAdresa): ChybyPoli {
  const chyby: ChybyPoli = {};
  const ulice = f.ulice.trim();
  if (!ulice) chyby.ulice = "Zadejte ulici a číslo popisné.";
  else if (ulice.length < 2 || ulice.length > 120) chyby.ulice = "Ulice musí mít 2–120 znaků.";
  const mesto = f.mesto.trim();
  if (!mesto) chyby.mesto = "Zadejte město.";
  else if (mesto.length < 2 || mesto.length > 80) chyby.mesto = "Město musí mít 2–80 znaků.";
  const psc = f.psc.trim();
  if (!psc) chyby.psc = "Zadejte poštovní směrovací číslo.";
  else if (!/^[0-9A-Za-z ]{2,10}$/.test(psc)) chyby.psc = "PSČ musí mít 2–10 znaků.";
  const zeme = f.zeme.trim().toUpperCase();
  if (!zeme) chyby.zeme = "Zadejte kód země (např. CZ).";
  else if (!/^[A-Z]{2}$/.test(zeme)) chyby.zeme = "Zadejte dvoísmenný kód země (např. CZ, SK, DE).";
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
