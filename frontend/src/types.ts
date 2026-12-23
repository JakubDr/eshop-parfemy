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

export interface Misto {
  id: string;
  typ: string;
  nazev: string;
  ulice: string;
  mesto: string;
  psc: string;
  otevreno: string;
}

export type KontaktNakupu = Pick<User, "jmeno" | "prijmeni" | "email" | "telefon">;

export interface ShippingMethod {
  mista: Misto[];
  demo_platby: boolean;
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
  host: boolean;
  kontakt: KontaktNakupu | null;
  misto: Misto | null;
  rezervace_do: string | null;
  simulace: boolean;
  lze_simulovat: boolean;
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
  host: boolean;
  zakaznik_jmeno: string;
  zakaznik_prijmeni: string;
  zakaznik_email: string;
  doprava_nazev: string;
}

export interface CheckoutPayload {
  kontakt: KontaktNakupu;
  misto_id?: string;
  dorucovaci_ulice: string;
  dorucovaci_mesto: string;
  dorucovaci_psc: string;
  dorucovaci_zeme: string;
  doprava_id: number;
  platba_metoda: MetodaPlatby;
  idempotency_klic: string;
  poznamka?: string | null;
}

/* ==========================================================================
   Fáze 7 (nevydaná 1.3.0) – administrátorská vrstva: přehled, zákazníci,
   produkty, sklad. Typy zrcadlí sekci „Fáze 7“ v app/schemas.py 1:1.
   ========================================================================== */

/** Databázový enum `typ` skladového pohybu. */
export type TypPohybu = "prodej" | "prijem" | "vraceni" | "korekce";

export const TYP_POHYBU_LABEL: Record<TypPohybu, string> = {
  prodej: "Prodej",
  prijem: "Příjem",
  vraceni: "Vrácení",
  korekce: "Korekce",
};

/** Filtr zásoby v administraci produktů (backend StavZasoby). */
export type StavZasoby = "skladem" | "nizka" | "vyprodane";

export const STAV_ZASOBY_LABEL: Record<StavZasoby, string> = {
  skladem: "Skladem",
  nizka: "Nízká zásoba",
  vyprodane: "Vyprodáno",
};

/** Řazení objednávek v administraci (SortOption v app/api/admin.py). */
export type AdminSortObjednavek =
  | "id_desc"
  | "id_asc"
  | "cena_desc"
  | "cena_asc"
  | "vytvoreno_desc"
  | "vytvoreno_asc";

export const ADMIN_SORT_OBJEDNAVEK_LABEL: Record<AdminSortObjednavek, string> = {
  id_desc: "Podle čísla – novější",
  id_asc: "Podle čísla – starší",
  cena_desc: "Cena – nejdražší",
  cena_asc: "Cena – nejlevnější",
  vytvoreno_desc: "Datum vytvoření – novější",
  vytvoreno_asc: "Datum vytvoření – starší",
};

/** Řazení zákazníků (SortOption v app/api/admin_customers.py). */
export type AdminSortZakazniku =
  | "registrace_desc"
  | "registrace_asc"
  | "jmeno_asc"
  | "obrat_desc"
  | "objednavky_desc";

export const ADMIN_SORT_ZAKAZNIKU_LABEL: Record<AdminSortZakazniku, string> = {
  registrace_desc: "Registrace – novější",
  registrace_asc: "Registrace – starší",
  jmeno_asc: "Jméno – od A",
  obrat_desc: "Obrat – nejvyšší",
  objednavky_desc: "Počet objednávek – nejvyšší",
};

/** Řazení produktů (SortOption v app/api/admin_products.py). */
export type AdminSortProduktu =
  | "id_desc"
  | "id_asc"
  | "cena_asc"
  | "cena_desc"
  | "sklad_asc"
  | "sklad_desc"
  | "nazev_asc";

export const ADMIN_SORT_PRODUKTU_LABEL: Record<AdminSortProduktu, string> = {
  id_desc: "Podle čísla – novější",
  id_asc: "Podle čísla – starší",
  cena_asc: "Cena – nejnižší",
  cena_desc: "Cena – nejvyšší",
  sklad_asc: "Zásoba – nejnižší",
  sklad_desc: "Zásoba – nejvyšší",
  nazev_asc: "Název – od A",
};

export interface AdminZakaznikBrief {
  zakaznik_id: number;
  jmeno: string;
  prijmeni: string;
  email: string;
  telefon: string | null;
  aktivni: boolean;
}

/** Administrátorský detail objednávky = zákaznický detail + identifikace zákazníka. */
export interface AdminOrderDetail extends OrderDetail {
  zakaznik: AdminZakaznikBrief | null;
}

export interface AdminZakaznik {
  zakaznik_id: number;
  jmeno: string;
  prijmeni: string;
  email: string;
  telefon: string | null;
  registrace: string;
  aktivni: boolean;
  ma_uctet: boolean;
  ucet_aktivni: boolean | null; // None pokud zákazník nemá zřízený login
  pocet_objednavek: number;
  hodnota_nestornovanych: number;
}

export interface AdminZakaznikDetail {
  lze_obnovit_pristup: boolean;
  zakaznik: AdminZakaznik;
  objednavky: OrderBrief[];
}

export interface AdminProdukt {
  parfem_id: number;
  nazev: string;
  koncentrace: Koncentrace;
  objem_ml: number;
  cena: number;
  skladem: number;
  znacka_id: number;
  kategorie_id: number;
  znacka_nazev: string;
  kategorie_nazev: string;
  urceni: Urceni;
  nizka_zasoba: boolean;
  vyprodano: boolean;
}

export interface AdminPohyb {
  pohyb_id: number;
  parfem_id: number;
  parfem_nazev: string;
  znacka_nazev: string;
  objednavka_id: number | null;
  typ: TypPohybu;
  zmena: number;
  stav_po: number;
  uzivatel_id: number | null;
  uzivatel_email: string | null;
  poznamka: string | null;
  cas: string;
}

export interface AdminProduktDetail extends AdminProdukt {
  hodnoceni: number | null;
  popis: string | null;
  znacka: Brand;
  kategorie: Category;
  posledni_pohyby: AdminPohyb[];
}

export interface AdminStavRozdeneleni {
  stav: StavObjednavky;
  pocet: number;
  hodnota: number;
}

export interface AdminTopProdukt {
  parfem_id: number;
  nazev: string;
  znacka_nazev: string;
  kusy_prodej: number;
}

export interface AdminDenniBod {
  trzby: number;
  den: string; // YYYY-MM-DD (UTC)
  objednavek: number;
  hodnota: number;
}

export interface AdminPrehled {
  zakazniku_celkem: number;
  zakazniku_aktivnich: number;
  objednavek_celkem: number;
  objednavek_nova: number;
  objednavek_v_obdobi: number;
  produktu_celkem: number;
  produktu_nizka_zasoba: number;
  produktu_vyprodanych: number;
  hodnota_nestornovanych: number;
  trzby_zaplacene: number;
  trzby_v_obdobi: number;
  posledni_objednavky: AdminOrder[];
  rozdeleni_stavu: AdminStavRozdeneleni[];
  top_prodej: AdminTopProdukt[];
  denni_rada: AdminDenniBod[];
  obdobi_od: string;
  obdobi_do: string;
}
