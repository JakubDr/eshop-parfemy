/**
 * Negativní testování formulářů (desktop 1440×900) – fáze 8C.
 *
 * Ověřuje, že chybné zadání zastaví frontend s česky hlášenou chybou po poli,
 * že se nikdy neodesle požadavek na API, a že odmítnutá objednávka
 * nevytvoří objednávku, nezmění zásoby a nesmaže košík.
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import {
  nacti_radek,
  pocet_kosiku,
  pocet_objednavek_zakaznika,
  sniz_zasobu,
  ukoncit_databazni_pool,
  zasoba,
} from "../helpers/db";
import {
  TESTOVACI_HESLO,
  kosik_api,
  novy_ucet,
  novy_email,
  objednavka_api,
  pridat_do_kosiku_api,
  registrace_api,
  telo_objednavky,
  zmen_mnostvi_api,
} from "../helpers/ucty";
import { fotka, prihlaseni_ui, sber_chyb, vypln_adresu } from "../helpers/ui";

test.afterAll(async () => {
  await ukoncit_databazni_pool();
});

/** Text chybového popisku pole s normalizací bílých míst (plain JS, ne matcher). */
async function textPole(strana: Page, id: string): Promise<string> {
  const t = (await strana.locator(`#${id}`).textContent()) ?? "";
  return t.replace(/\s+/g, " ").trim();
}

const PSC_NEGATIVNI = [
  { psc: "1234", zeme: "CZ", chyba: /5 číslic/ },
  { psc: "123456", zeme: "CZ", chyba: /5 číslic/ },
  { psc: "1234A", zeme: "CZ", chyba: /písmena v PSČ nepoužívejte/ },
  { psc: "12345", zeme: "CZ", ok: true },
  { psc: "123 45", zeme: "CZ", ok: true },
  { psc: "01001", zeme: "SK", ok: true },
  { psc: "1000", zeme: "SK", chyba: /5 číslic/ },
  { psc: "12345", zeme: "PL", chyba: /00-000/ },
  { psc: "00-001", zeme: "PL", ok: true },
  { psc: "12345", zeme: "AT", chyba: /4 číslice/ },
  { psc: "10115", zeme: "DE", ok: true },
  { psc: "SW1A 1AA", zeme: "GB", ok: true },
  { psc: "12345-6789", zeme: "US", ok: true },
  { psc: "!!!", zeme: "DE", chyba: /spojovníky/ },
  { psc: "1", zeme: "DE", chyba: /alespoň 2 znaky/ },
];

async function pripraveny_ucet(request: APIRequestContext, popis: string) {
  const ucet = await novy_ucet(request, popis);
  const pr = await pridat_do_kosiku_api(request, ucet.token, 2, 1);
  expect(pr.status).toBe(200);
  return ucet;
}

async function na_krok2(page: Page, request: APIRequestContext, popis: string) {
  const ucet = await pripraveny_ucet(request, popis);
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  await page.goto("/checkout");
  await expect(page.locator("#co-krok1")).toBeVisible();
  await page.getByRole("button", { name: "Pokračovat k dodacím údajům" }).click();
  await expect(page.locator("#co-krok2")).toBeVisible();
  return ucet;
}

test("prázdná povinná pole adrese – 3 chyby + fokus na první", async ({ page, request }) => {
  const sber = sber_chyb(page);
  await na_krok2(page, request, "adresa-prazdna");
  await page.getByRole("button", { name: "Pokračovat na dopravu" }).click();
  await expect.poll(() => textPole(page, "co-ulice-popis"), { timeout: 8_000 }).toBe("Zadejte ulici a číslo popisné.");
  await expect.poll(() => textPole(page, "co-mesto-popis"), { timeout: 8_000 }).toBe("Zadejte město.");
  await expect.poll(() => textPole(page, "co-psc-popis"), { timeout: 8_000 }).toBe("Zadejte poštovní směrovací číslo.");
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("co-ulice");
  await fotka(page, "N01-adresa-prazdna");
  sber.overeni();
});

test("pouze mezery v adrese se počítají jako prázdné", async ({ page, request }) => {
  const sber = sber_chyb(page);
  await na_krok2(page, request, "adresa-mezery");
  await vypln_adresu(page, { ulice: "   ", mesto: "   ", psc: "   " });
  await page.getByRole("button", { name: "Pokračovat na dopravu" }).click();
  await expect.poll(() => textPole(page, "co-ulice-popis"), { timeout: 8_000 }).toBe("Zadejte ulici a číslo popisné.");
  await expect.poll(() => textPole(page, "co-mesto-popis"), { timeout: 8_000 }).toBe("Zadejte město.");
  sber.overeni();
});

for (const pripad of PSC_NEGATIVNI) {
  test(`PSČ ${pripad.psc} pro ${pripad.zeme}`, async ({ page, request }) => {
    const sber = sber_chyb(page);
    const ucet = await na_krok2(page, request, `psc-${pripad.zeme}-${pripad.psc}`);
    const posts: string[] = [];
    page.on("request", (pozadavek) => {
      if (pozadavek.method() === "POST" && pozadavek.url().includes("/api/orders")) posts.push(pozadavek.url());
    });
    await vypln_adresu(page, { ulice: "Syntetická 1", mesto: "Syntetice", psc: pripad.psc, zeme: pripad.zeme });
    await page.getByRole("button", { name: "Pokračovat na dopravu" }).click();
    if (pripad.ok) {
      await expect(page.locator("#co-krok3")).toBeVisible();
    } else {
      await expect(page.locator("#co-psc-popis")).toContainText(pripad.chyba!);
      await expect(page.locator("#co-psc")).toHaveAttribute("aria-invalid", "true");
      await expect(page.locator("#co-krok2")).toBeVisible();
      expect(posts, "chybné PSČ nesmí odejít na API").toEqual([]);
      expect(await pocet_objednavek_zakaznika(ucet.email)).toBe(0);
    }
    sber.overeni();
  });
}

const ADRESA_PRIPADY = [
  { ulice: "Květná", chyba: /číslo domu/ },
  { ulice: "125", ok: true },
  { ulice: "12A", ok: true },
  { ulice: "125/7", ok: true },
  { ulice: "nám. Svobody 3", ok: true },
  { ulice: "///", chyba: /alespoň jedno písmeno nebo číslici/ },
];

for (const pripad of ADRESA_PRIPADY) {
  test(`adresa „${pripad.ulice}“`, async ({ page, request }) => {
    const sber = sber_chyb(page);
    const ucet = await na_krok2(page, request, `ulice-${pripad.ulice}`);
    await vypln_adresu(page, { ulice: pripad.ulice, mesto: "Syntetice", psc: "12345" });
    await page.getByRole("button", { name: "Pokračovat na dopravu" }).click();
    if (pripad.ok) {
      await expect(page.locator("#co-krok3")).toBeVisible();
    } else {
      await expect(page.locator("#co-ulice-popis")).toContainText(pripad.chyba!);
    }
    sber.overeni();
  });
}

const JMENA_OK = ["Vojtěch", "Dvořáková-Svobodová", "O'Hara", "Jan Nepomucký"];
for (const jmeno of JMENA_OK) {
  test(`jméno "${jmeno}" je legitimní`, async ({ page, request }) => {
    const sber = sber_chyb(page);
    const email = novy_email(`jmeno-${jmeno}`);
    await registrace_api(request, { email, jmeno, prijmeni: "Testovací" });
    await prihlaseni_ui(page, email, TESTOVACI_HESLO);
    const radek = await nacti_radek<{ jmeno: string }>("select jmeno from zakaznik where email = ?", [email]);
    expect(radek!.jmeno).toBe(jmeno);
    sber.overeni();
  });
}

const JMENA_CHYBA = [
  { jmeno: "J", chyba: /alespoň 2 znaky/ },
  { jmeno: "Jan47", chyba: /jen písmena/ },
  { jmeno: "J!", chyba: /jen písmena/ },
  { jmeno: "   ", chyba: /Zadejte jméno/ },
];
for (const pripad of JMENA_CHYBA) {
  test(`jméno „${pripad.jmeno.trim() || "mezer"}“ je zamítnuté`, async ({ page }) => {
    const sber = sber_chyb(page);
    await page.goto("/registrace");
    await page.fill("#reg-jmeno", pripad.jmeno);
    await page.fill("#reg-prijmeni", "Testovací");
    await page.fill("#reg-email", novy_email("jmeno-chyba"));
    await page.fill("#reg-heslo", TESTOVACI_HESLO);
    await page.getByRole("button", { name: "Vytvořit účet a přihlásit" }).click();
    await expect(page.locator("#reg-jmeno-popis")).toContainText(pripad.chyba);
    await expect(page).toHaveURL(/\/registrace/);
    sber.overeni();
  });
}

test("prázdná registrace – 4 chyby + fokus na jméno", async ({ page }) => {
  const sber = sber_chyb(page);
  await page.goto("/registrace");
  await page.getByRole("button", { name: "Vytvořit účet a přihlásit" }).click();
  await expect(page.locator("#reg-jmeno-popis")).toHaveText("Zadejte jméno.");
  await expect(page.locator("#reg-prijmeni-popis")).toHaveText("Zadejte příjmení.");
  await expect(page.locator("#reg-email-popis")).toHaveText("Zadejte e-mail.");
  await expect(page.locator("#reg-heslo-popis")).toHaveText("Zadejte heslo.");
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("reg-jmeno");
  await fotka(page, "N02-registrace-prazdna");
  sber.overeni();
});

const TELEFONY_OK = ["+420 600 123 456", "600 123 456", "600 123 45", "12345"];
for (const telefon of TELEFONY_OK) {
  test(`telefon "${telefon}" je legitimní`, async ({ request }) => {
    const r = await registrace_api(request, { email: novy_email(`tel-${telefon}`), telefon });
    expect(r.status).toBe(201);
  });
}

const TELEFONY_CHYBA = [
  { telefon: "+420 600 123 45", chyba: /9 číslic za předvolbou/ },
  { telefon: "600+123456", chyba: /jen na začátku/ },
  { telefon: "1234", chyba: /příliš krátké/ },
  { telefon: "6001234567890123456", chyba: /příliš dlouhé/ },
  { telefon: "abc123456789", chyba: /jen číslice/ },
];
for (const pripad of TELEFONY_CHYBA) {
  test(`telefon „${pripad.telefon}“ je zamítnutý`, async ({ page, request }) => {
    const sber = sber_chyb(page);
    await page.goto("/registrace");
    await page.fill("#reg-jmeno", "Test");
    await page.fill("#reg-prijmeni", "Testovací");
    await page.fill("#reg-email", novy_email(`tel-chyba`));
    await page.fill("#reg-heslo", TESTOVACI_HESLO);
    await page.fill("#reg-telefon", pripad.telefon);
    await page.getByRole("button", { name: "Vytvořit účet a přihlásit" }).click();
    await expect(page.locator("#reg-telefon-popis")).toContainText(pripad.chyba);
    await expect(page).toHaveURL(/\/registrace/);
    sber.overeni();
  });
}

test("město bez písmene je zamítnuté", async ({ page, request }) => {
  const sber = sber_chyb(page);
  await na_krok2(page, request, "mesto-cislice");
  await vypln_adresu(page, { ulice: "Syntetická 1", mesto: "11", psc: "12345" });
  await page.getByRole("button", { name: "Pokračovat na dopravu" }).click();
  await expect(page.locator("#co-mesto-popis")).toContainText("alespoň jedno písmeno");
  sber.overeni();
});

test("množství v košíku – API refuses neplatné hodnoty", async ({ request }) => {
  const ucet = await pripraveny_ucet(request, "mnostvi-api");
  expect((await zmen_mnostvi_api(request, ucet.token, 2, 0)).status).toBe(422);
  expect((await zmen_mnostvi_api(request, ucet.token, 2, 101)).status).toBe(422);
  expect((await zmen_mnostvi_api(request, ucet.token, 2, 50)).status).toBe(409); // nad zásobu (10)
  expect((await pridat_do_kosiku_api(request, ucet.token, 3, 0)).status).toBe(422);
  expect((await pridat_do_kosiku_api(request, ucet.token, 3, 101)).status).toBe(422);
  expect((await pridat_do_kosiku_api(request, ucet.token, 999, 1)).status).toBe(404);
  // košík zůstal nedotčený – jediná položka s počtem 1
  const kosik = await kosik_api(request, ucet.token);
  const polozky = kosik.polozky as { parfem_id: number; pocet: number }[];
  expect(polozky.length).toBe(1);
  expect(polozky[0].parfem_id).toBe(2);
  expect(polozky[0].pocet).toBe(1);
});

test("UI košík hlídá meze – tlačítka a clamp inputu", async ({ page, request }) => {
  const sber = sber_chyb(page);
  const ucet = await novy_ucet(request, "mnostvi-ui");
  // výrobek 19 má zásobu 1 – + tlačítko musí být hned na hranici (nesráží se
  // s testem 409, který si sahá na výrobek 18)
  expect((await pridat_do_kosiku_api(request, ucet.token, 19, 1)).status).toBe(200);
  await prihlaseni_ui(page, ucet.email, ucet.heslo);
  await page.goto("/kosik");
  const rada = page.locator(".cart__item").filter({ hasText: "Syntetická vůně 19" });
  await expect(rada.locator('.qty button[aria-label="Zvýšit"]')).toBeDisabled();
  await expect(rada.locator('.qty input[type="number"]')).toHaveValue("1");
  // zadání 99 se ořízne na zásobu
  await rada.locator('.qty input[type="number"]').fill("99");
  await expect(rada.locator('.qty input[type="number"]')).toHaveValue("1");
  // zadání 0 se ořízne na 1
  await rada.locator('.qty input[type="number"]').fill("0");
  await expect(rada.locator('.qty input[type="number"]')).toHaveValue("1");
  await expect(rada.locator('.qty button[aria-label="Snížit"]')).toBeDisabled();
  sber.overeni();
});

test("odmítnutá objednávka – nevytvoří objednávku, nezmění zásoby, nesmaže košík", async ({ page, request }) => {
  const sber = sber_chyb(page, [/http-409:/, /Failed to load resource/]);
  const ucet = await novy_ucet(request, "409-zasoba");
  // parfém 18: zásoba 2, v košíku 2 – pak zásoba klesne na 1 (ruční zásah do QA DB)
  expect((await pridat_do_kosiku_api(request, ucet.token, 18, 2)).status).toBe(200);
  await sniz_zasobu(18, 1);
  try {
    await prihlaseni_ui(page, ucet.email, ucet.heslo);
    await page.goto("/checkout");
    await expect(page.locator("#co-krok1")).toBeVisible();
    await expect(page.locator(".auth__error[role='alert']").first()).toContainText("menší zásobu");
    await page.getByRole("button", { name: "Pokračovat k dodacím údajům" }).click();
    await expect(page.locator(".auth__error[role='alert']").first()).toContainText("jinak objednávku nepošleme");
    await expect(page.locator("#co-krok1")).toBeVisible();
    // i přes UI bloku se pokusíme o API odeslání – backend musí zamítnout
    const r = await objednavka_api(request, ucet.token, telo_objednavky());
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain("na skladě je právě 1 ks");
    // SKUTEČNÝ STAV DB – nic se nestalo
    expect(await pocet_objednavek_zakaznika(ucet.email)).toBe(0);
    expect(await pocet_kosiku(ucet.email)).toBe(1);
    expect(await zasoba(18)).toBe(1);
    const pohyb = await nacti_radek<{ n: number }>(
      "select count(*) n from skladovy_pohyb where parfem_id = 18"
    );
    expect(Number(pohyb!.n)).toBe(0);
    await fotka(page, "N03-odmitnuta-409");
  } finally {
    await sniz_zasobu(18, 2); // úklid, aby bylo možné test opakovat
  }
  sber.overeni();
});
