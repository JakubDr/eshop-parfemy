/**
 * Scénář D – mobilní zobrazení (390×844, touch).
 * Hamburger menu, sbalené filtry, detail produktu, košík, checkout,
 * zákaznický profil, horizontální přetečení a trefné plochy tlačítek.
 */
import { expect, test, type Page } from "@playwright/test";
import { pocet_kosiku, ukoncit_databazni_pool } from "../helpers/db";
import { novy_ucet, pridat_do_kosiku_api } from "../helpers/ucty";
import {
  fotka,
  kosik_prohlizec,
  odhlaseni_ui,
  prihlaseni_ui,
  pretecteni,
  rozmery,
  sber_chyb,
  text_badge,
  vyber_dopravu,
  vypln_adresu,
} from "../helpers/ui";

test.afterAll(async () => {
  await ukoncit_databazni_pool();
});

async function badge_pootevreni_menu(strana: Page): Promise<string> {
  await strana.locator(".nav-toggle").click();
  const text = ((await strana.locator(".cart-badge").textContent()) ?? "").trim();
  await strana.locator(".nav-toggle").click();
  return text;
}

test("hamburger menu – otevření, odkazy a přechod na stránku", async ({ page, request }) => {
  const sber = sber_chyb(page);
  const ucet = await novy_ucet(request, "mobil-menu");
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  await page.goto("/");
  await expect(page.locator(".nav-toggle")).toBeVisible();
  await page.locator(".nav-toggle").click();
  await expect(page.locator("#hlavni-navigace.is-open")).toBeVisible();
  for (const text of ["Katalog", "Značky", "O projektu", "Košík", "Můj účet"]) {
    await expect(page.locator("#hlavni-navigace").getByRole("link", { name: text })).toBeVisible();
  }
  await fotka(page, "D01-hamburger-menu");
  await page.locator("#hlavni-navigace").getByRole("link", { name: "Značky" }).click();
  await expect(page).toHaveURL(/\/znacky/);
  await expect(page.locator("#hlavni-navigace.is-open")).toBeHidden();
  sber.overeni();
});

test("filtry na mobilu – sbalené, rozbalené, hledání, přetečení", async ({ page }) => {
  const sber = sber_chyb(page);
  await page.goto("/");
  await expect(page.locator("#filterove-pole")).toBeHidden();
  await page.locator(".filters__toggle").click();
  await expect(page.locator("#filterove-pole")).toBeVisible();
  await page.fill("#f-q", "Syntetická vůně 0");
  await expect(page.locator(".card")).toHaveCount(9);
  expect(await pretecteni(page), "na mobilu nic nepřetéká").toBe(0);
  await fotka(page, "D02-mobilni-filtry");
  sber.overeni();
});

test("detail produktu na mobilu – proklik z mřížky a přidání do košíku", async ({ page, request }) => {
  const sber = sber_chyb(page);
  const ucet = await novy_ucet(request, "mobil-detail");
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  await page.goto("/");
  await page.locator(".card__link").first().click();
  await expect(page).toHaveURL(/\/produkt\//);
  await expect(page.locator("h1.detail__name")).toBeVisible();
  expect(await pretecteni(page)).toBe(0);
  await page.locator(".detail__buy button.btn--gold").click();
  await expect(page.locator(".detail__flash--ok")).toBeVisible();
  expect(await badge_pootevreni_menu(page)).toBe("1");
  await fotka(page, "D03-mobil-detail");
  sber.overeni();
});

test("košík na mobilu – položky, množství, odebrání, trefné plochy", async ({ page, request }) => {
  const sber = sber_chyb(page);
  const ucet = await novy_ucet(request, "mobil-kosik");
  expect((await pridat_do_kosiku_api(request, ucet.token, 2, 1)).status).toBe(200);
  expect((await pridat_do_kosiku_api(request, ucet.token, 3, 1)).status).toBe(200);
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  await kosik_prohlizec(page);
  await expect(page.locator(".cart__item")).toHaveCount(2);
  const rada = page.locator(".cart__item").filter({ hasText: "Syntetická vůně 02" });
  await rada.locator('.qty button[aria-label="Zvýšit"]').click();
  await expect(rada.locator('.qty input[type="number"]')).toHaveValue("2");
  await rada.locator('.qty button[aria-label="Snížit"]').click();
  await expect(rada.locator('.qty input[type="number"]')).toHaveValue("1");
  expect(await pretecteni(page)).toBe(0);
  // trefné plochy – CSS slibuje ≥44 px pro standardní tlačítka, qty tlačítka ≥42
  const zvysit = await rozmery(page, '.cart__item .qty button[aria-label="Zvýšit"]');
  expect(zvysit).not.toBeNull();
  expect(zvysit!.h).toBeGreaterThanOrEqual(42);
  const odebrat = await rozmery(page, '.cart__item button.btn--sm');
  expect(odebrat).not.toBeNull();
  expect(odebrat!.h).toBeGreaterThanOrEqual(44);
  // název produktu je odkaz – ověříme alespoň jeho viditelnost a výšku řádku ≥44 px
  await expect(rada.locator(".cart__name")).toBeVisible();
  const rada_blok = await rozmery(page, ".cart__itemrow");
  expect(rada_blok).not.toBeNull();
  expect(rada_blok!.h).toBeGreaterThanOrEqual(44);
  await fotka(page, "D04-mobil-kosik");
  sber.overeni();
});

test("checkout na mobilu – kroky, odeslání, potvrzení, přetečení", async ({ page, request }) => {
  const sber = sber_chyb(page);
  const ucet = await novy_ucet(request, "mobil-checkout");
  // výrobek 4 – aby mobilní objednávka nesrážela zásobu desktopového testu
  expect((await pridat_do_kosiku_api(request, ucet.token, 4, 1)).status).toBe(200);
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  await kosik_prohlizec(page);
  await page.getByRole("button", { name: "Dokončit nákup" }).click();
  await expect(page.locator("#co-krok1")).toBeVisible();
  expect(await pretecteni(page)).toBe(0);
  await page.getByRole("button", { name: "Pokračovat k dodacím údajům" }).click();
  await expect(page.locator("#co-krok2")).toBeVisible();
  await vypln_adresu(page, { ulice: "125", mesto: "Syntetice", psc: "12345" });
  expect(await pretecteni(page)).toBe(0);
  const pokracovaci = await rozmery(page, ".gate__actions .btn--gold");
  expect(pokracovaci).not.toBeNull();
  expect(pokracovaci!.h).toBeGreaterThanOrEqual(44);
  await page.getByRole("button", { name: "Pokračovat na dopravu" }).click();
  await expect(page.locator("#co-krok3")).toBeVisible();
  await vyber_dopravu(page, "Pošta na poštu"); // 79 Kč, dobírka není podporovaná
  await expect(page.locator('.pay__opt input[type="radio"][value="dobirka"]')).toBeDisabled();
  expect(await pretecteni(page)).toBe(0);
  await page.getByRole("button", { name: "Pokračovat na rekapitulaci" }).click();
  await expect(page.locator("#co-krok4")).toBeVisible();
  expect(await pretecteni(page)).toBe(0);
  const odeslat = await rozmery(page, "button.btn--block");
  expect(odeslat).not.toBeNull();
  expect(odeslat!.h).toBeGreaterThanOrEqual(44);
  const [odpoved] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/orders") && r.request().method() === "POST"),
    page.getByRole("button", { name: "Odeslat objednávku" }).click(),
  ]);
  expect(odpoved.status()).toBe(201);
  await expect(page.locator("#hotovo-titul")).toBeVisible();
  expect(await pretecteni(page)).toBe(0);
  await fotka(page, "D05-mobil-potvrzeni");
  sber.overeni();
});

test("zákaznický profil na mobilu – přístup přes menu", async ({ page, request }) => {
  const sber = sber_chyb(page);
  const ucet = await novy_ucet(request, "mobil-ucet");
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  await page.goto("/");
  await page.locator(".nav-toggle").click();
  await page.locator("#hlavni-navigace").getByRole("link", { name: "Můj účet" }).click();
  await expect(page.locator("h1")).toHaveText("Můj účet");
  expect(await pretecteni(page)).toBe(0);
  await fotka(page, "D06-mobil-ucet");
  sber.overeni();
});

test("horizontální přetečení – všechny zákaznické stránky na mobilu", async ({ page, request }) => {
  const sber = sber_chyb(page);
  const ucet = await novy_ucet(request, "mobil-preteceni");
  expect((await pridat_do_kosiku_api(request, ucet.token, 2, 1)).status).toBe(200);
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  const stranky = ["/", "/znacky", "/produkt/1", "/objednavky", "/kosik", "/checkout", "/ucet"];
  for (const cesta of stranky) {
    await page.goto(cesta);
    expect(await pretecteni(page), `stránka ${cesta} nepřetéká`).toBe(0);
  }
  sber.overeni();
});
