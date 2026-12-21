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
  Brand,
  Cart,
  Category,
  CheckoutPayload,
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
  TokenResponse,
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
  if (status === 422) return "Zkontrolujte prosím zadaná data v formuláři.";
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

export function fetchMe(): Promise<User> {
  return requestJson<User>("/api/auth/me", { auth: true });
}

/* === kosik (fáze 2) ==================================================== */

export function fetchCart(): Promise<Cart> {
  return requestJson<Cart>("/api/cart", { auth: true });
}

export function addToCart(parfemId: number, pocet: number): Promise<Cart> {
  return requestJson<Cart>("/api/cart/items", {
    method: "POST",
    body: { parfem_id: parfemId, pocet },
    auth: true,
  });
}

export function setCartQuantity(parfemId: number, pocet: number): Promise<Cart> {
  return requestJson<Cart>(`/api/cart/items/${parfemId}`, {
    method: "PATCH",
    body: { pocet },
    auth: true,
  });
}

export function removeFromCart(parfemId: number): Promise<void> {
  return requestJson<void>(`/api/cart/items/${parfemId}`, { method: "DELETE", auth: true });
}

/* === objednávky (fáze 2) =============================================== */

export function createOrder(payload: CheckoutPayload): Promise<OrderDetail> {
  return requestJson<OrderDetail>("/api/orders", { method: "POST", body: payload, auth: true });
}

export function fetchMyOrders(signal?: AbortSignal): Promise<OrderBrief[]> {
  return requestJson<OrderBrief[]>("/api/orders", { auth: true, signal });
}

export function fetchMyOrder(objednavkaId: number, signal?: AbortSignal): Promise<OrderDetail> {
  return requestJson<OrderDetail>(`/api/orders/${objednavkaId}`, { auth: true, signal });
}

/* === administrace (fáze 2) ============================================= */

export function fetchAdminOrders(
  params: { stav?: StavObjednavky; page?: number; page_size?: number },
  signal?: AbortSignal,
): Promise<Page<AdminOrder>> {
  return requestJson<Page<AdminOrder>>("/api/admin/orders", {
    params: { ...params },
    auth: true,
    signal,
  });
}

export function fetchAdminOrder(objednavkaId: number): Promise<OrderDetail> {
  return requestJson<OrderDetail>(`/api/admin/orders/${objednavkaId}`, { auth: true });
}

export function updateOrderStatus(
  objednavkaId: number,
  stav: StavObjednavky,
  poznamka?: string | null,
): Promise<OrderDetail> {
  return requestJson<OrderDetail>(`/api/admin/orders/${objednavkaId}/status`, {
    method: "PATCH",
    body: { stav, poznamka: poznamka ?? null },
    auth: true,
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
  maximumFractionDigits: 0,
});

/** Formát datumu času podle cs-CZ (např. 12. 11. 2026 14:30). */
export const czDateTime = new Intl.DateTimeFormat("cs-CZ", {
  day: "numeric",
  month: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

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
