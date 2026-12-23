/**
 * Scénář A – katalog (desktop 1440×900).
 * Ověřuje: načtení produktů + obrázků, hledání, kombinované filtry,
 * řazení, stránkování, prázdné výsledky, detail produktu, návrat do katalogu.
 */
import { expect, test } from "@playwright/test";
import {
  badge_kosik,
  ceny_karet,
  fotka,
  karta_produktu,
  nazvy_karet,
  sber_chyb,
} from "../helpers/ui";

const VYBER = "Syntetická vůně";

test.beforeEach(async ({ page }) => {
  test.info().annotations.push({ type: "rozlišení", description: "desktop 1440×900" });
});

test("načtení katalogu – produkty, obrázky a hlavička", async ({ page }) => {
  const sber = sber_chyb(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Katalog parfémů" })).toBeVisible();
  await expect(page.locator(".card")).toHaveCount(12);
  await expect(page.locator(".result-count")).toHaveText(/20 parfémů ve výběru/);
  // hero kampaň + obrázky karet se musí rozkodovat
  await expect(page.locator(".hero")).toBeVisible();
  const karty = page.locator(".card");
  for (let i = 0; i < 4; i += 1) {
    const img = karty.nth(i).locator(".card__media img");
    await img.scrollIntoViewIfNeeded();
    await expect
      .poll(
        () => img.evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0),
        { timeout: 15_000 }
      )
      .toBe(true);
  }
  await fotka(page, "A01-katalog");
  sber.overeni();
});

test("vyhledávání – hledaný výraz zúží výběr", async ({ page }) => {
  const sber = sber_chyb(page);
  await page.goto("/");
  await page.fill("#f-q", `${VYBER} 0`);
  await expect(page.locator(".card")).toHaveCount(9);
  await expect(page.locator(".result-count")).toHaveText(/9 parfém/)
  expect(page.url()).toContain("q=");
  await expect(page.locator(".chip-active").filter({ hasText: "Hledané:" })).toBeVisible();
  await fotka(page, "A02-hledani");
  sber.overeni();
});

test("kombinované filtrování – značka + kategorie + cena", async ({ page }) => {
  const sber = sber_chyb(page);
  await page.goto("/");
  await page.selectOption("#f-znacka", { index: 1 }); // Alka Vůně
  await page.selectOption("#f-kategorie", { index: 1 }); // Dámská syntetika
  await page.fill("#f-min", "1500");
  await page.fill("#f-max", "2500");
  // Alka ∩ Dámská = 7 produktů; ceny 1500–2500 ponechávájí 3
  await expect(page.locator(".card")).toHaveCount(3);
  await expect(page.locator(".chip-active").filter({ hasText: "Značka: Alka Vůně" })).toBeVisible();
  await expect(page.locator(".chip-active").filter({ hasText: "Kategorie: Dámská syntetika" })).toBeVisible();
  await expect(page.locator(".chip-active").filter({ hasText: "Cena: 1500–2500 Kč" })).toBeVisible();
  await fotka(page, "A03-filtry");
  // reset přes tlačítko v pruhu filtrů
  await page.locator(".filters__reset").click();
  await expect(page.locator(".card")).toHaveCount(12);
  await expect(page.locator(".result-count")).toHaveText(/20 parfémů ve výběru/);
  sber.overeni();
});

test("řazení – cena sestupně a název A–Z", async ({ page }) => {
  const sber = sber_chyb(page);
  await page.goto("/");
  await page.selectOption("#f-sort", { label: "Od nejdražších" });
  // počkat na refetch – nejdražší je Syntetická vůně 20 (3 740 Kč)
  await expect
    .poll(async () => (await ceny_karet(page))[0], { timeout: 10_000 })
    .toBe(3740);
  const ceny = await ceny_karet(page);
  const sestupne = ceny.every((c, i) => i === 0 || ceny[i - 1] >= c);
  expect(sestupne, `ceny musí klesat: ${ceny.join(", ")}`).toBe(true);
  await page.selectOption("#f-sort", { label: "Podle názvu A–Z" });
  await expect
    .poll(async () => (await nazvy_karet(page))[0], { timeout: 10_000 })
    .toBe(`${VYBER} 01`);
  const nazvy = await nazvy_karet(page);
  const setrazenene = [...nazvy].sort((a, b) => a.localeCompare(b, "cs")).join("|") === nazvy.join("|");
  expect(setrazenene, `názvy musí být A–Z: ${nazvy.join(", ")}`).toBe(true);
  await fotka(page, "A04-radeni");
  sber.overeni();
});

test("stránkování – strana 1, 2 a návrat", async ({ page }) => {
  const sber = sber_chyb(page);
  await page.goto("/");
  await expect(page.locator(".pagination")).toContainText("1–12 z 20 · strana 1 / 2");
  await page.getByRole("button", { name: "Další →" }).click();
  await expect(page.locator(".card")).toHaveCount(8);
  await expect(page.locator(".pagination")).toContainText("13–20 z 20 · strana 2 / 2");
  await expect(page.getByRole("button", { name: "Další →" })).toBeDisabled();
  await fotka(page, "A05-strankovani");
  await page.getByRole("button", { name: "← Předchozí" }).click();
  await expect(page.locator(".card")).toHaveCount(12);
  sber.overeni();
});

test("prázdné výsledky – hláška a návrat resetem", async ({ page }) => {
  const sber = sber_chyb(page);
  await page.goto("/");
  await page.fill("#f-q", "Syntetická voňavka neexistující");
  await expect(page.getByText("Žádný parfém neodpovídá filtrům")).toBeVisible();
  await expect(page.locator(".card")).toHaveCount(0);
  await fotka(page, "A06-prazdne");
  await page.locator(".chip-active button").first().click();
  await expect(page.locator(".card")).toHaveCount(12);
  sber.overeni();
});

test("detail produktu a návrat do katalogu se zachovaným hledáním", async ({ page }) => {
  const sber = sber_chyb(page);
  await page.goto("/");
  await page.fill("#f-q", `${VYBER} 01`);
  await expect(page.locator(".card")).toHaveCount(1);
  await karta_produktu(page, `${VYBER} 01`).locator(".card__link").click();
  await expect(page).toHaveURL(/\/produkt\/1$/);
  await expect(page.getByRole("heading", { level: 1, name: `${VYBER} 01` })).toBeVisible();
  await expect(page.locator(".detail__price")).toHaveText(/1\s*137/);
  await fotka(page, "A07-detail");
  // návrat prohlížečem – katalog musí zůstat s hledaným výrazem
  await page.goBack();
  await expect(page).toHaveURL(/\/\?q=/);
  await expect(page.locator(".card")).toHaveCount(1);
  sber.overeni();
});
