/**
 * Scénář B – zákaznický účet (desktop 1440×900).
 * Registrace syntetického zákazníka, odmítnutí duplicity, přihlášení/odhlášení,
 * editace profilu, trvanlivost po reloadu, ochrana administrace.
 */
import { expect, test } from "@playwright/test";
import { API_URL } from "../helpers/env";
import { nacti_radek, pocet_kosiku, ukoncit_databazni_pool } from "../helpers/db";
import {
  TESTOVACI_HESLO,
  kosik_api,
  novy_ucet,
  novy_email,
  pridat_do_kosiku_api,
  registrace_api,
} from "../helpers/ucty";
import { fotka, odhlaseni_ui, prihlaseni_ui, registrace_ui, sber_chyb } from "../helpers/ui";

test.afterAll(async () => {
  await ukoncit_databazni_pool();
});

test("registrace syntetického zákazníka přes UI", async ({ page }) => {
  const sber = sber_chyb(page);
  const email = novy_email("registrace-ui");
  await registrace_ui(page, {
    jmeno: "Simona",
    prijmeni: "Syntetická",
    email,
    heslo: TESTOVACI_HESLO,
    telefon: "+420 600 123 456",
  });
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator(".header__username")).toHaveText("Simona");
  const zakaznik = await nacti_radek<{ jmeno: string; prijmeni: string; email: string }>(
    "select jmeno, prijmeni, email from zakaznik where email = ?",
    [email]
  );
  expect(zakaznik).toBeDefined();
  expect(zakaznik!.jmeno).toBe("Simona");
  await fotka(page, "B01-registrace-uspesna");
  sber.overeni();
});

test("odmítnutí duplicitní registrace – chyba pod polem e-mail", async ({ page, request }) => {
  const sber = sber_chyb(page, [/http-409:/, /Failed to load resource/]);
  const email = novy_email("duplicitni");
  const prvni = await registrace_api(request, { email, jmeno: "Pvlt", prijmeni: "Testovací" });
  expect(prvni.status).toBe(201);
  await registrace_ui(page, { jmeno: "Pvlt", prijmeni: "Testovací", email, heslo: TESTOVACI_HESLO });
  await expect(page.locator("#reg-email-popis")).toContainText("Tento e-mail už je zaregistrovaný");
  await expect(page).toHaveURL(/\/registrace/);
  // hodnoty zůstávají zachované, uživatel jen opraví e-mail
  await expect(page.locator("#reg-jmeno")).toHaveValue("Pvlt");
  await fotka(page, "B02-odmitnuta-duplicate");
  sber.overeni();
});

test("přihlášení a odhlášení + košík přežije odhlášení", async ({ page, request }) => {
  const sber = sber_chyb(page);
  const ucet = await novy_ucet(request, "login-flow");
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  await pridat_do_kosiku_api(request, ucet.token, 2, 1);
  await odhlaseni_ui(page);
  // košík je navázaný na účet, ne na session – po odhlášení zůstává v DB
  expect(await pocet_kosiku(ucet.email)).toBe(1);
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  const kosik = await kosik_api(request, ucet.token);
  expect((kosik.polozky as unknown[]).length).toBe(1);
  await fotka(page, "B03-phlaseni-po-odhlaseni");
  sber.overeni();
});

test("špatné heslo – obecná hláška bez prozrazení existence e-mailu", async ({ page, request }) => {
  const sber = sber_chyb(page, [/http-401:/, /Failed to load resource/]);
  const ucet = await novy_ucet(request, "spatne-heslo");
  await page.goto("/prihlaseni");
  await page.fill("#login-email", ucet.email);
  await page.fill("#login-heslo", "SpatneHeslo999");
  await page.getByRole("button", { name: "Přihlásit se", exact: true }).click();
  await expect(page.locator(".auth__error")).toContainText("Zadaný e-mail nebo heslo není správně");
  await expect(page.locator("#login-heslo")).toHaveValue("SpatneHeslo999");
  sber.overeni();
});

test("editace profilu + trvanlivost údajů po obnovení stránky", async ({ page, request }) => {
  const sber = sber_chyb(page);
  const ucet = await novy_ucet(request, "profil-editace");
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  await page.goto("/ucet");
  await expect(page.locator("#ucet-profil")).toBeVisible();
  await page.fill('input[name="jmeno"]', "Vojtěch");
  await page.fill('input[name="prijmeni"]', "Dvořáková");
  await page.fill('input[name="telefon"]', "+420 777 000 111");
  await page.getByRole("button", { name: "Uložit změny" }).click();
  await expect(page.locator(".banner--ok")).toContainText("Údaje jsme uložili");
  await fotka(page, "B04-profil-ulozen");
  // reload – token je v sessionStorage, hodnoty musí zůstat
  await page.reload();
  await expect(page.locator(".header__username")).toHaveText("Vojtěch");
  await expect(page.locator('input[name="jmeno"]')).toHaveValue("Vojtěch");
  await expect(page.locator('input[name="prijmeni"]')).toHaveValue("Dvořáková");
  await expect(page.locator('input[name="telefon"]')).toHaveValue("+420 777 000 111");
  const zakaznik = await nacti_radek<{ jmeno: string; prijmeni: string; telefon: string | null }>(
    "select jmeno, prijmeni, telefon from zakaznik where email = ?",
    [ucet.email]
  );
  expect(zakaznik!.jmeno).toBe("Vojtěch");
  expect(zakaznik!.prijmeni).toBe("Dvořáková");
  expect(zakaznik!.telefon).toBe("+420 777 000 111");
  sber.overeni();
});

test("prázdné jméno refuses PATCH – backend je autorita", async ({ page, request }) => {
  const sber = sber_chyb(page, [/http-422:/, /Failed to load resource/]);
  const ucet = await novy_ucet(request, "profil-prazdny");
  const r = await request.patch(`${API_URL}/api/auth/me`, {
    headers: { Authorization: `Bearer ${ucet.token}` },
    data: { jmeno: "   ", prijmeni: "Testovací", telefon: null },
  });
  expect(r.status()).toBe(422);
  sber.overeni();
});

test("ochrana administrace před zákazníkem – UI brána i API 403", async ({ page, request }) => {
  const sber = sber_chyb(page, [/http-403:/, /Failed to load resource/]);
  const ucet = await novy_ucet(request, "admin-ochrana");
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  await page.goto("/admin");
  await expect(page.getByText("Tato sekce je vyhrazená administrátorům")).toBeVisible();
  await fotka(page, "B05-admin-zakaznik-blokovan");
  const customers = await request.get(`${API_URL}/api/admin/customers`, {
    headers: { Authorization: `Bearer ${ucet.token}` },
  });
  expect(customers.status()).toBe(403);
  const orders = await request.get(`${API_URL}/api/admin/orders`, {
    headers: { Authorization: `Bearer ${ucet.token}` },
  });
  expect(orders.status()).toBe(403);
  sber.overeni();
});
