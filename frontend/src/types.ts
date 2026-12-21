/**
 * Typy zrcadli Pydantic modely backendu (app/schemas.py).
 * Kdyz backend zmeni tvar odpovědi, TypeScript nas upozorni na kazde
 * miste, kde je treba menit i frontend.
 */

export type Urceni = "damska" | "panska" | "unisex" | "detska";

export type Koncentrace = "EDC" | "EDT" | "EDP" | "Parfum" | "Extrait";

export type SortOption =
  | "cena_asc"
  | "cena_desc"
  | "hodnoceni_asc"
  | "hodnoceni_desc"
  | "nazev_asc";

export interface HealthResponse {
  status: string;
  db: string;
  db_check_ms: number;
}

export interface Brand {
  znacka_id: number;
  nazev: string;
  zeme_puvodu: string | null;
  rok_zalozeni: number | null;
  web: string | null;
  pocet_parfmu: number;
}

export interface Category {
  kategorie_id: number;
  nazev: string;
  urceni: Urceni;
  popis: string | null;
  aktivni: boolean;
  pocet_parfmu: number;
}

export interface ProductBrief {
  parfem_id: number;
  nazev: string;
  koncentrace: Koncentrace;
  objem_ml: number;
  cena: number;
  skladem: number;
  hodnoceni: number | null;
  znacka_id: number;
  kategorie_id: number;
  znacka_nazev: string;
  kategorie_nazev: string;
  urceni: Urceni;
}

export interface ProductDetail extends ProductBrief {
  popis: string | null;
  znacka: Brand;
  kategorie: Category;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

/** Aktivni stav filtru v katalogu (prazdne hodnoty se do dotazu nevysílají). */
export interface Filters {
  q: string;
  znackaId: number | null;
  kategorieId: number | null;
  cenaMin: string;
  cenaMax: string;
  sort: SortOption;
}

/* ==========================================================================
   Fáze 2 – autentizace, košík, objednávky, administrace.
   Každý typ níže zrcadlí Pydantic model z backendu (app/schemas.py).
   ========================================================================== */

export type StavObjednavky =
  | "nova"
  | "zaplacena"
  | "odeslana"
  | "dorucena"
  | "stornovana";

export type StavPlatby = "cekajici" | "zaplacena" | "odmitnuta" | "vracena";

export type MetodaPlatby =
  | "platebni_karta"
  | "bankovni_prevod"
  | "dobirka"
  | "hotovost";

export type UzivatelRole = "zakaznik" | "admin";

/** Popisné české labely pro výčty – data stále drží backend, jen je hezky pojmenujeme. */
export const STAV_OBJEDNAVKY_LABEL: Record<StavObjednavky, string> = {
  nova: "Nová",
  zaplacena: "Zaplacena",
  odeslana: "Odeslána",
  dorucena: "Doručena",
  stornovana: "Stornována",
};

export const STAV_PLATBY_LABEL: Record<StavPlatby, string> = {
  cekajici: "Čeká na zaplacení",
  zaplacena: "Zaplacena",
  odmitnuta: "Zamítnuta",
  vracena: "Vrácena",
};

export const METODA_PLATBY_LABEL: Record<MetodaPlatby, string> = {
  platebni_karta: "Platební karta",
  bankovni_prevod: "Bankovní převod",
  dobirka: "Dobírka",
  hotovost: "Hotovost při předání",
};

/** Český label pro databázové enum `urceni` – v UI nikdy nezobrazujeme syrovou hodnotu. */
export const URCENI_LABEL: Record<Urceni, string> = {
  damska: "Dámská",
  panska: "Pánská",
  unisex: "Unisex",
  detska: "Dětská",
};
/** Povolené přechody stavů – MUSÍ zůstat zrcadlem POVOLENE_PRECHODY v backendu. */
export const POVOLENE_PRECHODY: Record<StavObjednavky, StavObjednavky[]> = {
  nova: ["zaplacena", "stornovana"],
  zaplacena: ["odeslana", "stornovana"],
  odeslana: ["dorucena"],
  dorucena: [],
  stornovana: [],
};

export interface User {
  uzivatel_id: number;
  email: string;
  role: UzivatelRole;
  jmeno: string;
  prijmeni: string;
  telefon: string | null;
  zakaznik_id: number;
}

export interface TokenResponse {
  token: string;
  user: User;
}

export interface RegisterPayload {
  jmeno: string;
  prijmeni: string;
  email: string;
  heslo: string;
  telefon?: string | null;
}

export interface LoginPayload {
  email: string;
  heslo: string;
}

export interface ShippingMethod {
  doprava_id: number;
  nazev: string;
  cena: number;
  odhad_dni: number;
  sledovani: boolean;
  dobirka: boolean;
  dopravce_nazev: string;
}

export interface CartItem {
  polozka_id: number;
  parfem_id: number;
  nazev: string;
  znacka_nazev: string;
  kategorie_nazev: string;
  koncentrace: Koncentrace;
  objem_ml: number;
  cena: number;
  pocet: number;
  soucet: number;
  skladem: number;
}

export interface Cart {
  polozky: CartItem[];
  pocet_polozek: number;
  celkem_cena: number;
  celkem_s_dopravou: Record<number, number>;
}

export interface OrderItem {
  polozka_id: number;
  parfem_id: number;
  nazev: string;
  znacka_nazev: string;
  cena_za_kus: number;
  sleva_procent: number;
  pocet: number;
  soucet: number;
}

export interface PaymentInfo {
  platba_id: number;
  metoda: MetodaPlatby;
  castka: number;
  stav: StavPlatby;
  datum_platby: string | null;
  transakce: string | null;
}

export interface OrderHistoryEntry {
  historie_id: number;
  stav_od: StavObjednavky | null;
  stav_do: StavObjednavky;
  cas: string;
  uzivatel_id: number | null;
  poznamka: string | null;
}

export interface OrderDetail {
  objednavka_id: number;
  zakaznik_id: number;
  stav: StavObjednavky;
  vytvoreno: string;
  celkova_cena: number;
  cena_dopravy: number;
  dorucovaci_ulice: string;
  dorucovaci_mesto: string;
  dorucovaci_psc: string;
  dorucovaci_zeme: string;
  poznamka: string | null;
  tracking_kod: string | null;
  doprava_nazev: string;
  dopravce_nazev: string;
  platba: PaymentInfo | null;
  polozky: OrderItem[];
  historie: OrderHistoryEntry[];
}

export interface OrderBrief {
  objednavka_id: number;
  vytvoreno: string;
  stav: StavObjednavky;
  celkova_cena: number;
  pocet_polozek: number;
}

export interface AdminOrder extends OrderBrief {
  zakaznik_jmeno: string;
  zakaznik_prijmeni: string;
  zakaznik_email: string;
  doprava_nazev: string;
}

export interface CheckoutPayload {
  dorucovaci_ulice: string;
  dorucovaci_mesto: string;
  dorucovaci_psc: string;
  dorucovaci_zeme: string;
  doprava_id: number;
  platba_metoda: MetodaPlatby;
  idempotency_klic: string;
  poznamka?: string | null;
}
