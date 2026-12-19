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
