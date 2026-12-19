/**
 * Jedinny vstup pro komunikaci s backendem.
 *
 * - Vsechna volani jsou relativni (`/api/...`) → Vite proxy (vite.config.ts)
 *   je posila na backend; ve stejnem stylu pak postaci jeden Ingress v K8s.
 * - Kazdy pozadavek ma 15s timeout + umoznuje zruseni pres AbortSignal,
 *   aby rychle po sobe jdouci hledani neprišlo o vysledky out-of-order.
 */
import type {
  Brand,
  Category,
  Filters,
  HealthResponse,
  Page,
  ProductBrief,
  ProductDetail,
} from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const REQUEST_TIMEOUT_MS = 15_000;

async function getJson<T>(
  path: string,
  params?: Record<string, string | number | undefined>,
  externalSignal?: AbortSignal,
): Promise<T> {
  const query = new URLSearchParams();
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") query.set(key, String(value));
    }
  }
  const url = query.toString() ? `${path}?${query.toString()}` : path;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      let detail = `Chyba API ${response.status}`;
      try {
        const body = (await response.json()) as { detail?: unknown };
        if (typeof body.detail === "string") detail = body.detail;
        else if (body.detail) detail = "Neplatny vstup – zkontroluj zadane hodnoty.";
      } catch {
        /* odpoved bez JSON tela – pouzijeme obecny text */
      }
      throw new ApiError(response.status, detail);
    }
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(
        0,
        externalSignal?.aborted
          ? "Požadavek byl zrušen novším hledáním."
          : "API neodpovídá do 15 s – je spuštěné? Je databáze zdravá?",
      );
    }
    throw new ApiError(0, "Nepodařilo se navázat spojení s API (je spuštěné?)");
  } finally {
    clearTimeout(timeout);
  }
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return getJson<HealthResponse>("/api/health", undefined, signal);
}

export function fetchBrands(signal?: AbortSignal): Promise<Brand[]> {
  return getJson<Brand[]>("/api/brands", undefined, signal);
}

export function fetchCategories(signal?: AbortSignal): Promise<Category[]> {
  return getJson<Category[]>("/api/categories", undefined, signal);
}

export function fetchProducts(
  filters: Filters,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<Page<ProductBrief>> {
  return getJson<Page<ProductBrief>>(
    "/api/products",
    {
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
  );
}

export function fetchProductDetail(
  id: number,
  signal?: AbortSignal,
): Promise<ProductDetail> {
  return getJson<ProductDetail>(`/api/products/${id}`, undefined, signal);
}

/** Formátování ceny podle cs-CZ (např. 1 790 Kč). */
export const czk = new Intl.NumberFormat("cs-CZ", {
  style: "currency",
  currency: "CZK",
  maximumFractionDigits: 0,
});
