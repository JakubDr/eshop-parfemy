import { expect, test } from "@playwright/test";
import { novy_email, registrace_api } from "../helpers/ucty";
import { pretecteni, sber_chyb } from "../helpers/ui";

test("změna vlastního hesla, kontrola polí a nové přihlášení", async ({ page, request }) => {
  const kontrola = sber_chyb(page);
  const email = novy_email("zmena");
  await page.goto("/prihlaseni");
  const [puvodni, nove] = await page.evaluate(() => [crypto.randomUUID() + "a1", crypto.randomUUID() + "a1"]);
  const ucet = await registrace_api(request, { email, heslo: puvodni });
  expect(ucet.status).toBe(201);

  async function prihlasit(hodnota: string) {
    await page.fill("#login-email", email);
    await page.fill("#login-heslo", hodnota);
    await page.getByRole("button", { name: "Přihlásit se", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
  }
  await prihlasit(puvodni);
  await page.goto("/ucet");
  const tlacitko = page.getByRole("button", { name: "Změnit heslo" });
  await tlacitko.click();
  await expect(page.locator("#heslo-soucasne")).toBeFocused();
  await page.getByRole("button", { name: "Zobrazit nové heslo" }).click();
  await expect(page.locator("#heslo-nove")).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Skrýt nové heslo" }).click();
  await page.fill("#heslo-soucasne", puvodni);
  await page.fill("#heslo-nove", nove);
  await page.fill("#heslo-potvrzeni", puvodni);
  await tlacitko.click();
  await expect(page.locator("#heslo-potvrzeni-chyba")).toContainText("neshodují");
  expect(await pretecteni(page)).toBe(0);
  await page.fill("#heslo-potvrzeni", nove);
  await tlacitko.click();
  await expect(page.locator(".auth__info")).toContainText("Heslo bylo změněno");
  await prihlasit(nove);
  kontrola.overeni();
});

test("obnova neprozrazuje účet a po obnovení stránky nezůstane odkaz", async ({ page }) => {
  const kontrola = sber_chyb(page);
  await page.goto("/prihlaseni");
  await page.getByRole("link", { name: "Zapomněli jste heslo?" }).click();
  const odeslat = page.getByRole("button", { name: "Požádat o odkaz" });
  await odeslat.click();
  await expect(page.locator("#obnova-chyba")).toBeVisible();
  await page.fill("#obnova-email", novy_email("obnova"));
  await odeslat.click();
  await expect(page.locator(".auth__info")).toContainText("neposílají");
  // Pouze formát fragmentu, bez skutečného přístupového údaje.
  await page.evaluate(() => { location.href = "/nove-heslo#" + "x".repeat(43); });
  await expect(page.locator("#heslo-nove")).toBeVisible();
  expect(await page.evaluate(() => !location.hash && !location.search)).toBe(true);
  expect(await pretecteni(page)).toBe(0);
  await page.reload();
  await expect(page.getByText(/Odkaz chybí/)).toBeVisible();
  kontrola.overeni();
});
