/**
 * UI pomoci pro prohlížeč – sběr chyb z konzole, screenshoty do artefaktů,
 * ovládání headeru, košíku, checkoutu a měření přetečení.
 */
import fs from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

export const ARTIFACTY_DIR = path.resolve(__dirname, "..", "..", "artifacts", "qa-v1.4.0", "screenshots");

/** Sběr chyb z konzole + HTTP. `povolene` jsou regexy na očekávané chyby. */
export type SberChyb = {
  chyby: string[];
  overeni(): void;
};

const VYCHOZI_POVOLENE = [/favicon/i, /vite\.svg/i];

export function sber_chyb(strana: Page, povolene: RegExp[] = []): SberChyb {
  const chyby: string[] = [];
  const povolenych = [...VYCHOZI_POVOLENE, ...povolene];
  strana.on("console", (zprava) => {
    if (zprava.type() === "error") chyby.push(`console: ${zprava.text()}`);
  });
  strana.on("pageerror", (chyba) => chyby.push(`pageerror: ${chyba.message}`));
  strana.on("response", (odpoved) => {
    if (odpoved.status() >= 400) chyby.push(`http-${odpoved.status()}: ${odpoved.url()}`);
  });
  return {
    chyby,
    overeni() {
      const skutecne = chyby.filter((text) => !povolenych.some((regex) => regex.test(text)));
      expect(skutecne, `Neočekávané chyby v konzoli: ${JSON.stringify(skutecne)}`).toEqual([]);
    },
  };
}

/** Screenshot do artifacts/qa-v1.4.0/screenshots/ (složka je v .gitignore). */
export async function fotka(strana: Page, nazev: string): Promise<void> {
  fs.mkdirSync(ARTIFACTY_DIR, { recursive: true });
  const bezpecny = nazev.replace(/[^a-z0-9_-]+/gi, "_");
  await strana.screenshot({ path: path.join(ARTIFACTY_DIR, `${bezpecny}.png`), fullPage: false });
}

/** Horizontální přetečení dokumentu v px (0 = vše uvnitř okna). */
export async function pretecteni(strana: Page): Promise<number> {
  return strana.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
}

/** Rozměry prvku (pro kontrolu trefitelnosti ≥ 44 px). */
export async function rozmery(strana: Page, selektor: string): Promise<{ w: number; h: number } | null> {
  const prvek = strana.locator(selektor).first();
  const box = await prvek.boundingBox();
  return box ? { w: box.width, h: box.height } : null;
}

export async function registrace_ui(
  strana: Page,
  data: { jmeno: string; prijmeni: string; email: string; heslo: string; telefon?: string }
): Promise<void> {
  await strana.goto("/registrace");
  await strana.fill("#reg-jmeno", data.jmeno);
  await strana.fill("#reg-prijmeni", data.prijmeni);
  await strana.fill("#reg-email", data.email);
  await strana.fill("#reg-heslo", data.heslo);
  if (data.telefon !== undefined) await strana.fill("#reg-telefon", data.telefon);
  await strana.getByRole("button", { name: "Vytvořit účet a přihlásit" }).click();
}

export async function prihlaseni_ui(strana: Page, email: string, heslo: string): Promise<void> {
  await strana.goto("/prihlaseni");
  await strana.fill("#login-email", email);
  await strana.fill("#login-heslo", heslo);
  await strana.getByRole("button", { name: "Přihlásit se", exact: true }).click();
  // po přihlášení se v hlavičce objeví tlačítko Odhlásit (viditelné na desktopu i mobilu)
  await expect(odhlasit_tlacitko(strana)).toBeVisible();
}

export function odhlasit_tlacitko(strana: Page) {
  return strana.locator(".header__auth button").filter({ hasText: "Odhlásit" });
}

export async function odhlaseni_ui(strana: Page): Promise<void> {
  await odhlasit_tlacitko(strana).click();
  await expect(odhlasit_tlacitko(strana)).toBeHidden();
}

/** Název produktu přes aria-label odkazu na kartě – přesní, bez kolizí. */
export function karta_produktu(strana: Page, nazev: string) {
  return strana.locator(".card").filter({
    has: strana.locator(`.card__link[aria-label$="– ${nazev}"]`),
  });
}

/** Přidání produktu z karty v katalogu + potvrzující blesk. */
export async function pridat_do_kosiku_z_karty(strana: Page, nazev: string): Promise<void> {
  const karta = karta_produktu(strana, nazev);
  await karta.locator("button.btn--gold.btn--sm").click();
  await expect(karta.locator(".card__flash--ok")).toBeVisible();
}

export function badge_kosik(strana: Page) {
  return strana.locator(".cart-badge");
}

export function text_badge(strana: Page): Promise<string> {
  return badge_kosik(strana).textContent().then((t) => (t ?? "").trim());
}

/** Otevření košíku přes hlavní navigaci (mobil i desktop). */
export async function kosik_prohlizec(strana: Page): Promise<void> {
  const odkaz = strana.locator("#hlavni-navigace").getByRole("link", { name: /Košík/ });
  if (await odkaz.isVisible()) {
    await odkaz.click();
  } else {
    await strana.locator(".nav-toggle").click();
    await odkaz.click();
  }
  await expect(strana).toHaveURL(/\/kosik/);
}

/** Hodnota pole (pro kontrolu po reloadu). */
export function hodnota_pole(strana: Page, id: string): Promise<string> {
  return strana.locator(`#${id}`).inputValue();
}

/** Naplnění adrese v checkoutu – vždy přepíše i předvyplněné hodnoty. */
export async function vypln_adresu(
  strana: Page,
  a: { ulice?: string; mesto?: string; psc?: string; zeme?: string }
): Promise<void> {
  if (a.ulice !== undefined) await strana.fill("#co-ulice", a.ulice);
  if (a.mesto !== undefined) await strana.fill("#co-mesto", a.mesto);
  if (a.psc !== undefined) await strana.fill("#co-psc", a.psc);
  if (a.zeme !== undefined) await strana.fill("#co-zeme", a.zeme);
}

/** Vybrání dopravy podle jména (radio je uvnitř labelu). */
export async function vyber_dopravu(strana: Page, nazev: string): Promise<void> {
  await strana.locator(".ship__opt").filter({ hasText: nazev }).click();
}

/** Vybrání platby podle labelu (Dobírka, Platební karta…). */
export async function vyber_platbu(strana: Page, label: string): Promise<void> {
  await strana.locator(".pay__opt").filter({ hasText: label }).click();
}

/** Tlačítko kroku ve stepperu (1…4). */
export function krok_tlacitko(strana: Page, poradi: number) {
  return strana.locator(".stepper__item").nth(poradi - 1).locator("button");
}

/** "1 234 Kč" → 1234 (Intl používá nenulovou mezeru). */
export function parse_czk(text: string): number {
  const cista = text.replace(/[\s\u00a0]/g, "").replace(/Kč/g, "").replace(",", ".").replace(/\s/g, "");
  return Number(cista);
}

/** Načtení obrázku – true jen pokud je really decoded. */
export async function obrazek_nacten(strana: Page, selektor: string): Promise<boolean> {
  return strana.locator(selektor).first().evaluate((el) => {
    const img = el instanceof HTMLImageElement ? el : el.querySelector("img");
    if (!img) return false;
    return img.complete && img.naturalWidth > 0;
  });
}

/** Jména produktů na kartách (pro kontrolu řazení). */
export async function nazvy_karet(strana: Page): Promise<string[]> {
  return strana.locator(".card__name").allTextContents();
}

/** Ceny na kartách (pro kontrolu řazení podle ceny). */
export async function ceny_karet(strana: Page): Promise<number[]> {
  const texty = await strana.locator(".card__price").allTextContents();
  return texty.map(parse_czk);
}
