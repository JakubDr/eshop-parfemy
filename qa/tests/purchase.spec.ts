/**
 * Scénář C – zákaznický nákup (desktop 1440×900, serial).
 * Košík → checkout → objednávka → historie → opakovaný nákup.
 * Klíčové je srovnání UI ↔ API ↔ skutečný stav databáze.
 */
import { expect, test } from "@playwright/test";
import {
  nacti_objednavku,
  nacti_radek,
  pocet_kosiku,
  pocet_objednavek_zakaznika,
  pocet_pohybu,
  soucet_polozek,
  ukoncit_databazni_pool,
  zasoba,
} from "../helpers/db";
import type { Ucet } from "../helpers/ucty";
import { novy_ucet, pridat_do_kosiku_api } from "../helpers/ucty";
import {
  badge_kosik,
  fotka,
  kosik_prohlizec,
  odhlaseni_ui,
  parse_czk,
  prihlaseni_ui,
  pridat_do_kosiku_z_karty,
  sber_chyb,
  text_badge,
  vyber_dopravu,
  vyber_platbu,
  vypln_adresu,
} from "../helpers/ui";

// Serial režim: testy sdílejí účet vytvořený v checkout testu.
test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  await ukoncit_databazni_pool();
});

const VYBER = "Syntetická vůně";
const PRODUKT_02 = `${VYBER} 02`; // 1 274 Kč
const PRODUKT_03 = `${VYBER} 03`; // 1 411 Kč

let ucet_checkout: Ucet | null = null;
let objednavka_id: number | null = null;

test("košík – přidání více produktů, změna množství, odebrání, součty", async ({ page, request }) => {
  const sber = sber_chyb(page);
  const ucet = await novy_ucet(request, "kosik-operace");
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  await page.goto("/");
  await pridat_do_kosiku_z_karty(page, PRODUKT_02);
  await pridat_do_kosiku_z_karty(page, PRODUKT_03);
  expect(await text_badge(page)).toBe("2");

  await kosik_prohlizec(page);
  await expect(page.locator(".cart__item")).toHaveCount(2);
  const radky = page.locator(".cart__item");
  const rada02 = radky.filter({ hasText: PRODUKT_02 });
  const rada03 = radky.filter({ hasText: PRODUKT_03 });
  // součet položky = cena × počet (1 ks)
  expect(parse_czk((await rada02.locator(".cart__line").textContent())!)).toBe(1274);
  // zvýšení počtu tlačítkem +
  await rada02.locator('.qty button[aria-label="Zvýšit"]').click();
  await expect(rada02.locator(".cart__line")).toHaveText(/2\s*548/);
  // přímé zadání počtu do pole
  await rada02.locator('.qty input[type="number"]').fill("3");
  await expect(rada02.locator(".cart__line")).toHaveText(/3\s*822/);
  expect(await text_badge(page)).toBe("4");
  // celkové součty sedí: 3×1274 + 1×1411 = 5233
  const grand = parse_czk((await page.locator(".cart__grand strong").textContent())!);
  expect(grand).toBe(5233);
  const soucty = await page.locator(".cart__line").allTextContents();
  expect(soucty.reduce((a, t) => a + parse_czk(t), 0)).toBe(grand);
  await fotka(page, "C01-kosik-po-zmenach");

  // odebrání položky
  await rada03.locator('button:has-text("Odebrat")').click();
  await expect(page.locator(".cart__item")).toHaveCount(1);
  expect(parse_czk((await page.locator(".cart__grand strong").textContent())!)).toBe(3822);
  expect(await text_badge(page)).toBe("3");

  // DB: košík sedí se zobrazením, zásoba se nákupem do košíku nemění
  // (absolutní hodnota není stabilní napříč běhy – srovnáváme deltou)
  const zasoba_pred = [await zasoba(2), await zasoba(3)];
  expect(await pocet_kosiku(ucet.email)).toBe(1);
  expect([await zasoba(2), await zasoba(3)]).toEqual(zasoba_pred);
  sber.overeni();
});

test("checkout – kroky, návraty, doprava, platba, objednávka, DB konzistence", async ({ page, request }) => {
  const sber = sber_chyb(page);
  const ucet = await novy_ucet(request, "checkout-flow");
  ucet_checkout = ucet;
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  // položky vložíme API, aby test košíku zůstal nezávislý
  const pr = await pridat_do_kosiku_api(request, ucet.token, 2, 2);
  expect(pr.status).toBe(200);
  const pr2 = await pridat_do_kosiku_api(request, ucet.token, 3, 1);
  expect(pr2.status).toBe(200);

  await page.goto("/checkout");
  // KROK 1 – zboží
  await expect(page.locator("#co-krok1")).toBeVisible();
  expect(await page.locator(".mini li").count()).toBe(2);
  expect(parse_czk((await page.locator(".cart__grand strong").textContent())!)).toBe(3959);
  await page.getByRole("button", { name: "Pokračovat k dodacím údajům" }).click();
  // KROK 2 – adresa (PSČ s mezerou – backend ukládá ořezanou hodnotu)
  await expect(page.locator("#co-krok2")).toBeVisible();
  await vypln_adresu(page, {
    ulice: "Syntetická 125/7",
    mesto: "Syntetice",
    psc: "123 45",
    zeme: "CZ",
  });
  await page.getByRole("button", { name: "Pokračovat na dopravu" }).click();
  // KROK 3 – doprava: výchozí je nejlevnější (Osobní odběr 0 Kč)
  await expect(page.locator("#co-krok3")).toBeVisible();
  const vychozi = page.locator(".ship__opt.is-active");
  await expect(vychozi).toContainText("Osobní odběr");
  await vyber_dopravu(page, "Pošta do ruky"); // 89 Kč, dobírku umožňuje
  await vyber_platbu(page, "Dobírka");
  await expect(page.locator('.pay__opt.is-active').filter({ hasText: "Dobírka" })).toBeVisible();
  // přepnutí na dopravu bez dobírky → automatická výměna platby + hláška
  await vyber_dopravu(page, "Kurýr na balíkovnu"); // 69 Kč, dobirka=0
  await expect(page.locator(".auth__info")).toContainText("platbu jsme přepnuli na platební kartu");
  await expect(page.locator('.pay__opt.is-active').filter({ hasText: "Platební karta" })).toBeVisible();
  await expect(page.locator('.pay__opt input[type="radio"][value="dobirka"]')).toBeDisabled();
  // zpět na podporovanou dopravu, dobírka je znovu na výběr
  await vyber_dopravu(page, "Pošta do ruky");
  await vyber_platbu(page, "Dobírka");
  expect(parse_czk((await page.locator(".cart__grand strong").last().textContent())!)).toBe(3959 + 89);
  await fotka(page, "C02-krok3-doprava");
  // NÁVRATY MEZI KROKY – data musí zůstat
  await page.getByRole("button", { name: "← Zpět na dodací údaje" }).click();
  await expect(page.locator("#co-ulice")).toHaveValue("Syntetická 125/7");
  await expect(page.locator("#co-psc")).toHaveValue("123 45");
  await page.getByRole("button", { name: "← Zpět na košík" }).click();
  await expect(page.locator("#co-krok1")).toBeVisible();
  expect(await page.locator(".mini li").count()).toBe(2);
  await page.getByRole("button", { name: "Pokračovat k dodacím údajům" }).click();
  await page.getByRole("button", { name: "Pokračovat na dopravu" }).click();
  await expect(page.locator(".ship__opt.is-active")).toContainText("Pošta do ruky");
  // KROK 4 – rekapitulace
  await page.getByRole("button", { name: "Pokračovat na rekapitulaci" }).click();
  await expect(page.locator("#co-krok4")).toBeVisible();
  const soucty = page.locator(".checkout__review .totals dd");
  expect(parse_czk((await soucty.nth(0).textContent())!)).toBe(3959);
  expect(parse_czk((await soucty.nth(1).textContent())!)).toBe(89);
  expect(parse_czk((await page.locator(".checkout__review .cart__grand strong").textContent())!)).toBe(4048);
  const addr = (await page.locator(".order__addr").textContent())!;
  expect(addr).toContain("Syntetická 125/7");
  expect(addr).toContain("Syntetice");
  expect(addr).toContain("CZ");
  await expect(page.locator(".order__muted").filter({ hasText: "Pošta do ruky" }).first()).toBeVisible();
  await fotka(page, "C03-krok4-rekapitulace");
  // návrat na změnu adrese a zpět na rekapitulaci přes stepper
  await page.getByRole("button", { name: "← Změnit dodací údaje" }).click();
  await expect(page.locator("#co-krok2")).toBeVisible();
  await page.locator(".stepper__item").nth(3).locator("button").click();
  await expect(page.locator("#co-krok4")).toBeVisible();

  // ODESLANÍ – jediná objednávka
  const zasoba_pred = [await zasoba(2), await zasoba(3)];
  const [odpoved] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/orders") && r.request().method() === "POST"),
    page.getByRole("button", { name: "Odeslat objednávku" }).click(),
  ]);
  expect(odpoved.status()).toBe(201);
  const tel = await odpoved.json();
  objednavka_id = tel.objednavka_id;
  await expect(page).toHaveURL(new RegExp(`/objednavka/${objednavka_id}$`));
  await expect(page.locator("#hotovo-titul")).toBeVisible();
  // NBSP – desítkový oddělovač Intl cs-CZ
  await expect(page.locator(".hotovo p").first()).toContainText(/4[\s\u00a0]048/);
  await fotka(page, "C04-potvrzeni-objednavky");

  // KOŠÍK SE VYPRÁZDNIL
  await expect(page.locator(".cart-badge")).toHaveCount(0);
  await page.goto("/kosik");
  await expect(page.getByText("Košík je prázdný")).toBeVisible();

  // SKUTEČNÝ STAV DATABÁZE – nikoli jen HTTP status
  const obj = await nacti_objednavku(ucet.email);
  expect(obj).toBeDefined();
  expect(Number(obj!.celkova_cena)).toBe(4048);
  expect(Number(obj!.cena_dopravy)).toBe(89);
  expect(obj!.stav).toBe("nova");
  expect(obj!.dorucovaci_psc).toBe("123 45");
  expect(obj!.dorucovaci_ulice).toBe("Syntetická 125/7");
  expect(obj!.platba_metoda).toBe("dobirka");
  expect(obj!.platba_stav).toBe("cekajici");
  expect(Number(obj!.platba_castka)).toBe(4048);
  expect(Number(obj!.doprava_cena)).toBe(89);
  expect(Number(obj!.doprava_dobirka)).toBe(1);
  const objednavka_db_id = Number(obj!.objednavka_id);
  await expect(soucet_polozek(objednavka_db_id)).resolves.toBe(3959);
  expect(await pocet_pohybu(objednavka_db_id, "prodej")).toBe(2);
  // zásoba musela klesnout přesně o prodané kusy (delta, ne absolutní hodnota)
  expect([await zasoba(2), await zasoba(3)]).toEqual([zasoba_pred[0] - 2, zasoba_pred[1] - 1]);
  expect(await pocet_kosiku(ucet.email)).toBe(0);
  const historie = await nacti_radek<{ n: number }>(
    "select count(*) n from historie_objednavky where objednavka_id = ? and stav_od is null and stav_do = 'nova'",
    [objednavka_db_id]
  );
  expect(Number(historie!.n)).toBe(1);

  // HISTORIE V UI
  await page.goto("/objednavky");
  const rada = page.locator(".order-row").filter({ hasText: `Objednávka #${objednavka_id}` });
  await expect(rada).toBeVisible();
  await expect(rada.locator(".pill")).toHaveText("Nová");
  await fotka(page, "C05-historie");
  sber.overeni();
});

test("historie a detail objednávky – položky s historickými cenami", async ({ page }) => {
  const sber = sber_chyb(page);
  const ucet = ucet_checkout;
  expect(ucet).toBeDefined();
  await prihlaseni_ui(page, ucet!.email, ucet!.heslo);
  await page.goto(`/objednavka/${objednavka_id}`);
  await expect(page.getByRole("heading", { level: 1, name: `Objednávka #${objednavka_id}` })).toBeVisible();
  const bunky = page.locator(".order-table--items tbody td");
  expect(await bunky.count()).toBeGreaterThanOrEqual(8);
  const text = (await page.locator(".order-table--items").textContent())!;
  // Intl cs-CZ používá mezi číslicemi nenulovou mezeru (NBSP)
  expect(text).toMatch(/1[\s\u00a0]274/);
  expect(text).toMatch(/1[\s\u00a0]411/);
  await fotka(page, "C06-detail-objednavky");
  sber.overeni();
});

test("opakovaný nákup – zboží se vrátí do košíku ve stejných počtech", async ({ page }) => {
  const sber = sber_chyb(page);
  const ucet = ucet_checkout;
  expect(ucet).toBeDefined();
  await prihlaseni_ui(page, ucet!.email, ucet!.heslo);
  await page.goto(`/objednavka/${objednavka_id}`);
  await page.getByRole("button", { name: "Přidat zboží znovu do košíku" }).click();
  await expect(badge_kosik(page)).toHaveText("3");
  expect(await text_badge(page)).toBe("3");
  await kosik_prohlizec(page);
  await expect(page.locator(".cart__item")).toHaveCount(2);
  const rada02 = page.locator(".cart__item").filter({ hasText: PRODUKT_02 });
  await expect(rada02.locator('.qty input[type="number"]')).toHaveValue("2");
  const rada03 = page.locator(".cart__item").filter({ hasText: PRODUKT_03 });
  await expect(rada03.locator('.qty input[type="number"]')).toHaveValue("1");
  expect(await pocet_kosiku(ucet!.email)).toBe(2);
  expect(await pocet_objednavek_zakaznika(ucet!.email)).toBe(1); // opakování samo o sobě novou objednávku nevytvoří
  await fotka(page, "C07-opakovany-nakup");
  sber.overeni();
});
