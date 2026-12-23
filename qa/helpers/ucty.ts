/**
 * Pomocníci pro API – registrace, přihlášení, košík, objednávky.
 * Testy tak mohou rychle připravovat data, zatímco klíčové úkony probíhají
 * přes prohlížeč (registrace, nákup).
 */
import type { APIRequestContext } from "@playwright/test";
import { API_URL, TEST_HESLO } from "./env";

export type Ucet = { email: string; heslo: string; token: string };

export function novy_email(popis: string): string {
  const cas = Date.now().toString(36);
  const nahodny = Math.random().toString(36).slice(2, 8);
  const cisty_popis = popis
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return `qa8c-${cisty_popis}-${cas}${nahodny}@velora-qa.example.net`;
}

export const TESTOVACI_HESLO = TEST_HESLO;

async function volani(ctx: APIRequestContext, cesta: string, init: Record<string, unknown> = {}) {
  return ctx.fetch(`${API_URL}${cesta}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers as Record<string, string> | undefined) },
  });
}

export async function registrace_api(
  ctx: APIRequestContext,
  data: { jmeno?: string; prijmeni?: string; email?: string; heslo?: string; telefon?: string | null }
): Promise<{ status: number; body: unknown }> {
  const r = await volani(ctx, "/api/auth/register", {
    method: "POST",
    data: {
      jmeno: data.jmeno ?? "Syntetický",
      prijmeni: data.prijmeni ?? "Zákazník",
      email: data.email ?? novy_email("ucet"),
      heslo: data.heslo ?? TESTOVACI_HESLO,
      telefon: data.telefon === undefined ? "+420 600 000 000" : data.telefon,
    },
  });
  let body: unknown = null;
  try {
    body = await r.json();
  } catch {
    body = await r.text();
  }
  return { status: r.status(), body };
}

export async function prihlaseni_api(ctx: APIRequestContext, email: string, heslo: string): Promise<string> {
  const r = await volani(ctx, "/api/auth/login", { method: "POST", data: { email, heslo } });
  if (r.status() !== 200) {
    throw new Error(`Přihlášení selhalo: ${r.status()} ${await r.text()}`);
  }
  const body = (await r.json()) as { token: string };
  return body.token;
}

export async function novy_ucet(ctx: APIRequestContext, popis: string): Promise<Ucet> {
  const email = novy_email(popis);
  const r = await registrace_api(ctx, { email });
  if (r.status !== 201) {
    throw new Error(`Registrace syntetického účtu selhala: ${r.status} ${JSON.stringify(r.body)}`);
  }
  const body = r.body as { token: string };
  return { email, heslo: TESTOVACI_HESLO, token: body.token };
}

export async function kosik_api(ctx: APIRequestContext, token: string): Promise<Record<string, unknown>> {
  const r = await volani(ctx, "/api/cart", { method: "GET", headers: { Authorization: `Bearer ${token}` } });
  if (r.status() !== 200) {
    throw new Error(`Načtení košíku selhalo: ${r.status()} ${await r.text()}`);
  }
  return (await r.json()) as Record<string, unknown>;
}

export async function pridat_do_kosiku_api(
  ctx: APIRequestContext,
  token: string,
  parfem_id: number,
  pocet = 1
): Promise<{ status: number; body: unknown }> {
  const r = await volani(ctx, "/api/cart/items", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    data: { parfem_id, pocet },
  });
  let body: unknown = null;
  try {
    body = await r.json();
  } catch {
    body = await r.text();
  }
  return { status: r.status(), body };
}

export async function zmen_mnostvi_api(
  ctx: APIRequestContext,
  token: string,
  parfem_id: number,
  pocet: number
): Promise<{ status: number; body: unknown }> {
  const r = await volani(ctx, `/api/cart/items/${parfem_id}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    data: { pocet },
  });
  let body: unknown = null;
  try {
    body = await r.json();
  } catch {
    body = await r.text();
  }
  return { status: r.status(), body };
}

export async function odebrat_polozku_api(ctx: APIRequestContext, token: string, parfem_id: number): Promise<number> {
  const r = await volani(ctx, `/api/cart/items/${parfem_id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  return r.status();
}

export async function objednavka_api(
  ctx: APIRequestContext,
  token: string,
  payload: Record<string, unknown>
): Promise<{ status: number; body: unknown }> {
  const r = await volani(ctx, "/api/orders", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    data: payload,
  });
  let body: unknown = null;
  try {
    body = await r.json();
  } catch {
    body = await r.text();
  }
  return { status: r.status(), body };
}

export async function admin_api(ctx: APIRequestContext, token: string, cesta: string): Promise<number> {
  const r = await volani(ctx, `/api/admin${cesta}`, { method: "GET", headers: { Authorization: `Bearer ${token}` } });
  return r.status();
}

/** Standardní tělo objednávky – klient nikdy neposílá částky. */
export function telo_objednavky(
  prekvadeni: Partial<Record<string, unknown>> = {}
): Record<string, unknown> {
  return {
    dorucovaci_ulice: "Syntetická 125/7",
    dorucovaci_mesto: "Syntetice",
    dorucovaci_psc: "12345",
    dorucovaci_zeme: "CZ",
    doprava_id: 1,
    platba_metoda: "platebni_karta",
    idempotency_klic: globalThis.crypto.randomUUID(),
    ...prekvadeni,
  };
}
