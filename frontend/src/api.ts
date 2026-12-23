/**
 * Jedinny vstup pro komunikaci s backendem.
 *
 * - Vsechna volani jsou relativni (`/api/...`) → Vite proxy (vite.config.ts)
 *   je posila na backend; ve stejnem stylu pak postaci jeden Ingress v K8s.
 * - Kazdy pozadavek ma 15s timeout + umoznuje zruseni pres AbortSignal,
 *   aby rychle po sobe jdouci hledani neprišlo o vysledky out-of-order.
 * - Autentizovane routy (kosik, objednávky, admin) posílají `Authorization:
 *   Bearer <token>` z tokenStore. Kdyz backend vrati 401, volame
 *   `onUnauthorized` handler (nastavi ho AuthProvider), ktery odhlasi.
 */
import { getToken } from "./tokenStore";
import type {
  AdminOrder,
  AdminOrderDetail,
  AdminPohyb,
  AdminPrehled,
  AdminProdukt,
  AdminProduktDetail,
  AdminSortObjednavek,
  AdminSortProduktu,
  AdminSortZakazniku,
  AdminZakaznik,
  AdminZakaznikDetail,
  Brand,
  Cart,
  Category,
  CheckoutPayload,
  Koncentrace,
  Filters,
  HealthResponse,
  LoginPayload,
  OrderBrief,
  OrderDetail,
  Page,
  ProductBrief,
  ProductDetail,
  RegisterPayload,
  ShippingMethod,
  StavObjednavky,
  StavZasoby,
  TokenResponse,
  TypPohybu,
  User,
} from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Syrový `detail` z backendu (např. pole u 422) – jen pro validaci, nikdy ne pro přímé zobrazení. */
    public detail: unknown = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const REQUEST_TIMEOUT_MS = 15_000;

type Params = Record<string, string | number | boolean | undefined>;

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  params?: Params;
  auth?: boolean;
  adminSearch?: string;
  signal?: AbortSignal;
}

/**
 * Text + syrový `detail` neúspěšné odpovědi. Uživatel vždy dostane česky
 * srozumitelnou větu – angličtinu pydanticu ani internal errors nikdy
 * neukazujeme; syrový detail si ponecháváme jen na mapování chyb po polích.
 */
async function nactiChybu(response: Response): Promise<{ text: string; detail: unknown }> {
  let text = "Na serveru došlo k chybě. Zkuste to prosím později.";
  let detail: unknown = null;
  try {
    const body = (await response.json()) as { detail?: unknown };
    detail = body.detail;
    if (typeof body.detail === "string") text = prelozDetail(response.status, body.detail);
  } catch {
    /* odpověď bez JSON těla – ponecháme obecný text */
  }
  return { text, detail };
}

/**
 * 422/5xx nikdy nevrátí syrový výstup backendu. 401/403/404/409 má backend
 * vědomě české a bezpečné hlášky (bez prozrazení existence účtů).
 */
function prelozDetail(status: number, detail: string): string {
  if (status >= 500) return "Na serveru došlo k neočekávané chybě. Zkuste to prosím později.";
  if (status === 422) return "Zkontrolujte prosím zadaná data ve formuláři.";
  return detail;
}

let unauthorizedHandler: (() => void) | null = null;

/** AuthProvider sem napoji callback, ktery po 401 odhlasi (token vyprsel/apod.). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

async function requestJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, params, auth = false, signal } = options;

  const query = new URLSearchParams();
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") query.set(key, String(value));
    }
  }
  const url = query.toString() ? `${path}?${query.toString()}` : path;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  // Jména a e-maily nepatří do URL v přístupovém logu proxy.
  if (path.startsWith("/api/guest/")) headers["X-Velora"] = "1";
  if (options.adminSearch) headers["X-Admin-Search"] = encodeURIComponent(options.adminSearch);
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) {
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    if (response.status === 401 && auth && unauthorizedHandler) unauthorizedHandler();

    if (!response.ok) {
      const chyba = await nactiChybu(response);
      throw new ApiError(response.status, chyba.text, chyba.detail);
    }

    // 204 No Content – zadne telo, vracime null (volani to cekaji).
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      // Zrušeno VOLATELEM (např. novější hledání nahradilo starší) – původní
      // AbortError necháme projít, aby se nedal zaměnit s timeoutem.
      if (signal?.aborted) throw error;
      console.warn("API request timed out (15 s)");
      throw new ApiError(0, "Odpověď se nevrátila ani do 15 sekund – zkuste to prosím později.");
    }
    console.warn("API unreachable", error);
    throw new ApiError(0, "Nepodařilo se spojit se serverem – zkuste to prosím později.");
  } finally {
    clearTimeout(timeout);
  }
}

/* === katalog (fáze 1) ================================================== */

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/health", { signal });
}

export function fetchBrands(signal?: AbortSignal): Promise<Brand[]> {
  return requestJson<Brand[]>("/api/brands", { signal });
}

export function fetchCategories(signal?: AbortSignal): Promise<Category[]> {
  return requestJson<Category[]>("/api/categories", { signal });
}

export function fetchShipping(signal?: AbortSignal): Promise<ShippingMethod[]> {
  return requestJson<ShippingMethod[]>("/api/shipping", { signal });
}

export function fetchProducts(
  filters: Filters,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<Page<ProductBrief>> {
  return requestJson<Page<ProductBrief>>("/api/products", {
    params: {
      q: filters.q || undefined,
      znacka_id: filters.znackaId ?? undefined,
      kategorie_id: filters.kategorieId ?? undefined,
      cena_min: filters.cenaMin || undefined,
      cena_max: filters.cenaMax || undefined,
      sort: filters.sort,
      page,
      page_size: pageSize,
    },
    signal,
  });
}

export function fetchProductDetail(
  id: number,
  signal?: AbortSignal,
): Promise<ProductDetail> {
  return requestJson<ProductDetail>(`/api/products/${id}`, { signal });
}

/* === autentizace (fáze 2) ============================================== */

export function register(payload: RegisterPayload): Promise<TokenResponse> {
  return requestJson<TokenResponse>("/api/auth/register", { method: "POST", body: payload });
}

export function login(payload: LoginPayload): Promise<TokenResponse> {
  return requestJson<TokenResponse>("/api/auth/login", { method: "POST", body: payload });
}

type NoveHeslo = { nove: string; potvrzeni: string };

export function zmenHeslo(body: NoveHeslo & { soucasne: string }) {
  return requestJson<void>("/api/auth/password", { method: "POST", body, auth: true });
}

export function obnovHeslo(body: NoveHeslo & { kod: string }) {
  return requestJson<void>("/api/auth/reset-password", { method: "POST", body });
}

export function dostupnostObnovy(signal: AbortSignal) {
  return requestJson<{ dostupna: boolean }>("/api/auth/recovery", { signal });
}

export function pozadejOObnovu(email: string) {
  return requestJson<{ detail: string }>("/api/auth/forgot-password", { method: "POST", body: { email } });
}

export function obnovPristup(id: number, soucasne: string, potvrzeno: boolean) {
  return requestJson<{ detail: string }>(`/api/admin/customers/${id}/reset-password`, {
    method: "POST", body: { soucasne, potvrzeno }, auth: true,
  });
}

export type Kontakt = Pick<User, "jmeno" | "prijmeni" | "telefon">;

export function updateProfile(body: Kontakt): Promise<User> {
  return requestJson<User>("/api/auth/me", { method: "PATCH", body, auth: true });
}

export function fetchMe(): Promise<User> {
  return requestJson<User>("/api/auth/me", { auth: true });
}

/* === kosik (fáze 2) ==================================================== */

export function fetchCart(): Promise<Cart> {
  return getToken()
    ? requestJson<Cart>("/api/guest/merge", { method: "POST", auth: true })
    : requestJson<Cart>("/api/guest/cart");
}

export function addToCart(parfemId: number, pocet: number): Promise<Cart> {
  return requestJson<Cart>(getToken() ? "/api/cart/items" : "/api/guest/cart/items", {
    method: "POST",
    body: { parfem_id: parfemId, pocet },
    auth: true,
  });
}

export function setCartQuantity(parfemId: number, pocet: number): Promise<Cart> {
  return requestJson<Cart>(`/api/${getToken() ? "" : "guest/"}cart/items/${parfemId}`, {
    method: "PATCH",
    body: { pocet },
    auth: true,
  });
}

export function removeFromCart(parfemId: number): Promise<void> {
  return requestJson<void>(`/api/${getToken() ? "" : "guest/"}cart/items/${parfemId}`, { method: "DELETE", auth: true });
}

/* === objednávky (fáze 2) =============================================== */

export function createOrder(payload: CheckoutPayload, host: boolean): Promise<OrderDetail> {
  return requestJson<OrderDetail>(host ? "/api/guest/orders" : "/api/orders", { method: "POST", body: payload, auth: !host });
}

export function detailHosta(id: number, signal?: AbortSignal) {
  return requestJson<OrderDetail>(`/api/guest/orders/${id}`, { signal });
}

export function simulovat(order: OrderDetail, vysledek: "uspech" | "zamitnuti" | "zruseni") {
  return requestJson<OrderDetail>(`/api/${order.host ? "guest/" : ""}orders/${order.objednavka_id}/simulation`, {
    method: "POST", auth: !order.host,
    body: { vysledek, historie_id: order.historie[order.historie.length - 1].historie_id },
  });
}

export function fetchMyOrders(signal?: AbortSignal): Promise<OrderBrief[]> {
  return requestJson<OrderBrief[]>("/api/orders", { auth: true, signal });
}

export function fetchMyOrder(objednavkaId: number, signal?: AbortSignal): Promise<OrderDetail> {
  return requestJson<OrderDetail>(`/api/orders/${objednavkaId}`, { auth: true, signal });
}

/* === administrace – objednávky (fáze 2, rozšíření fáze 7) ============ */

export function fetchAdminOrders(
  params: {
    stav?: StavObjednavky;
    q?: string;
    od?: string;
    do?: string;
    sort?: AdminSortObjednavek;
    page?: number;
    page_size?: number;
  },
  signal?: AbortSignal,
): Promise<Page<AdminOrder>> {
  const { q, ...filters } = params;
  return requestJson<Page<AdminOrder>>("/api/admin/orders", {
    params: filters,
    adminSearch: q,
    auth: true,
    signal,
  });
}

export function fetchAdminOrder(objednavkaId: number): Promise<AdminOrderDetail> {
  return requestJson<AdminOrderDetail>(`/api/admin/orders/${objednavkaId}`, { auth: true });
}

export function updateOrderStatus(
  objednavkaId: number,
  stav: StavObjednavky,
  poznamka?: string | null,
): Promise<AdminOrderDetail> {
  return requestJson<AdminOrderDetail>(`/api/admin/orders/${objednavkaId}/status`, {
    method: "PATCH",
    body: { stav, poznamka: poznamka ?? null },
    auth: true,
  });
}

/* === administrace – přehled (fáze 7) =================================== */

export function fetchAdminPrehled(
  params: { od?: string; do?: string } = {},
  signal?: AbortSignal,
): Promise<AdminPrehled> {
  return requestJson<AdminPrehled>("/api/admin/prehled", { params, auth: true, signal });
}

/* === administrace – zákazníci (fáze 7) ================================ */

export function fetchAdminCustomers(
  params: { q?: string; sort?: AdminSortZakazniku; page?: number; page_size?: number },
  signal?: AbortSignal,
): Promise<Page<AdminZakaznik>> {
  const { q, ...filters } = params;
  return requestJson<Page<AdminZakaznik>>("/api/admin/customers", {
    params: filters,
    adminSearch: q,
    auth: true,
    signal,
  });
}

export function fetchAdminCustomer(zakaznikId: number): Promise<AdminZakaznikDetail> {
  return requestJson<AdminZakaznikDetail>(`/api/admin/customers/${zakaznikId}`, { auth: true });
}

/** Upravit lze jen jméno, příjmení a telefon – e-mail/role se měnit nedají. */
export function updateAdminCustomer(
  zakaznikId: number,
  payload: { jmeno?: string; prijmeni?: string; telefon?: string | null },
): Promise<AdminZakaznikDetail> {
  return requestJson<AdminZakaznikDetail>(`/api/admin/customers/${zakaznikId}`, {
    method: "PATCH",
    body: payload,
    auth: true,
  });
}

/** Deaktivace okamžitě zabíjí i dříve vydané tokeny zákazníka. */
export function deactivateAdminCustomer(zakaznikId: number): Promise<AdminZakaznikDetail> {
  return requestJson<AdminZakaznikDetail>(`/api/admin/customers/${zakaznikId}/deactivate`, {
    method: "POST",
    auth: true,
  });
}

export function activateAdminCustomer(zakaznikId: number): Promise<AdminZakaznikDetail> {
  return requestJson<AdminZakaznikDetail>(`/api/admin/customers/${zakaznikId}/activate`, {
    method: "POST",
    auth: true,
  });
}

/* === administrace – produkty a sklad (fáze 7) ========================= */

export interface AdminProduktCreatePayload {
  nazev: string;
  znacka_id: number;
  kategorie_id: number;
  koncentrace: Koncentrace;
  objem_ml: number;
  cena: number;
  popis?: string | null;
  pocetni_zasoba: number;
}

export interface AdminProduktPatchPayload {
  nazev?: string;
  popis?: string | null;
  cena?: number;
  koncentrace?: Koncentrace;
  objem_ml?: number;
  znacka_id?: number;
  kategorie_id?: number;
}

export function fetchAdminProducts(
  params: {
    q?: string;
    znacka_id?: number;
    kategorie_id?: number;
    zasoba?: StavZasoby;
    sort?: AdminSortProduktu;
    page?: number;
    page_size?: number;
  },
  signal?: AbortSignal,
): Promise<Page<AdminProdukt>> {
  return requestJson<Page<AdminProdukt>>("/api/admin/products", {
    params: { ...params },
    auth: true,
    signal,
  });
}

export function fetchAdminProduct(parfemId: number): Promise<AdminProduktDetail> {
  return requestJson<AdminProduktDetail>(`/api/admin/products/${parfemId}`, { auth: true });
}

export function createAdminProduct(payload: AdminProduktCreatePayload): Promise<AdminProduktDetail> {
  return requestJson<AdminProduktDetail>("/api/admin/products", {
    method: "POST",
    body: payload,
    auth: true,
  });
}

export function updateAdminProduct(
  parfemId: number,
  payload: AdminProduktPatchPayload,
): Promise<AdminProduktDetail> {
  return requestJson<AdminProduktDetail>(`/api/admin/products/${parfemId}`, {
    method: "PATCH",
    body: payload,
    auth: true,
  });
}

/** Ruční změna zásoby – vždy se zapíše podepsaný pohyb do ledgeru. */
export function adjustAdminStock(
  parfemId: number,
  payload: { zmena: number; dovod: string },
): Promise<AdminProduktDetail> {
  return requestJson<AdminProduktDetail>(`/api/admin/products/${parfemId}/stock`, {
    method: "POST",
    body: payload,
    auth: true,
  });
}

export function fetchAdminStockPohyby(
  params: { parfem_id?: number; typ?: TypPohybu; page?: number; page_size?: number },
  signal?: AbortSignal,
): Promise<Page<AdminPohyb>> {
  return requestJson<Page<AdminPohyb>>("/api/admin/stock/pohyby", {
    params: { ...params },
    auth: true,
    signal,
  });
}

/* === pomucky =========================================================== */

/**
 * UUID v4 pro idempotency klic checkoutu. Vyuziva `crypto.randomUUID` (vsechny
 * moderne prohlizece + Node). Opakované odeslání téhož formuláře pouzije STEJNY
 * klic → backend vrati tutéž objednávku misto duplikatu.
 */
export function novyIdempotencyKlic(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  // nouzovy fallback podle RFC 4122 v4 (pro velmi stare prostredi)
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Formátování ceny podle cs-CZ (např. 1 790 Kč). */
export const czk = new Intl.NumberFormat("cs-CZ", {
  style: "currency",
  currency: "CZK",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** Formát datumu času podle cs-CZ (např. 12. 11. 2026 14:30). */
export const czDateTime = new Intl.DateTimeFormat("cs-CZ", {
  day: "numeric",
  month: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Formát čistého datumu podle cs-CZ (např. 12. 11. 2026) – pole `den` z denní řady. */
export const czDateOnly = new Intl.DateTimeFormat("cs-CZ", {
  day: "numeric",
  month: "numeric",
  year: "numeric",
});

/**
 * Datum bez času (YYYY-MM-DD) z přehledu – parsování přes `T00:00:00Z`,
 * aby JS neposunul datum podle lokální časové zóny.
 */
export function formatUtcDate(isoDate: string): string {
  return czDateOnly.format(new Date(`${isoDate}T00:00:00Z`));
}

/**
 * Naivní UTC cas z backendu (ISO bez offsetu, např. `2026-11-12T14:30:00`).
 * Bez oznaceni casove zony by ji JS `new Date()` povazoval za LOCAL time –
 * to by posunulo datum. Proto doplnime `Z` (UTC) pred parsovani.
 */
export function parseUtcNaive(iso: string): Date {
  const normalized = /[Zz]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
  return new Date(normalized);
}

export function formatUtcNaive(iso: string): string {
  return czDateTime.format(parseUtcNaive(iso));
}
