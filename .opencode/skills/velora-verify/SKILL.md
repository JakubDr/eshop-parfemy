---
name: VELORA – ověření UI
description: Ověřovací playbook pro frontend VELORA – Playwright + mock API, rozlišení, překryv tlačítek, kontrast, přístupnost, screenshoty do artifacts/
---

# VELORA – ověření UI

Ověřování UI se provádí přes **Playwright MCP** proti `vite preview` (slouží
`dist/`, port 4173) nebo `vite dev` (5173). Pokud neběží backend/MySQL
(Docker chybí, MySQL na 13306/3306 neběží), **mockni API na úrovni prohlížeče**
(`page.route('**/api/**', …)`) syntetickými daty odvozenými od školního dumpu
(`db/initdb/01-eshop_parfemy.sql`). Nikdy nespouštěj ověřování proti produkci.

## Postup
1. `cd frontend` → `cmd /c "npm run build"` (musí projít) a `cmd /c "npm run preview"` na pozadí.
2. Ověř `http://localhost:4173/` vrací 200.
3. V `browser_run_code_unsafe` nasad mock + provede měření; viz šablona níže.
4. Screenshoty ukládej do `artifacts/velora-v1.1.0/` (nebo aktuální verze) –adresář je v `.gitignore`, nekommituje se.
5. Každou zjištěnou chybu zapíš do `docs/WORK_PROGRESS.md` jako FAILED/NOT VERIFIED.

## Rozlišení (5)
360×800 · 390×844 · 768×1024 · 1366×768 · 1920×1080.
Měř na každém: `documentElement.scrollWidth - clientWidth` (musí být 0),
počet sloupců `.grid` (1/1/3/4), viditelnost `.nav-toggle`, výšku `.hero`.
Na 390 navíc otevř mobilní menu (`.nav-toggle` → `.header__nav.is-open`).

## Klíčové metriky (JS v page.evaluate)
- **Překryv tlačítka „Do košíku“** (regrese P0 z 1.0.1): střed `.card__row .btn--gold`
  musí `elementFromPoint` vrátit `BUTTON` (ne `<a>` karty). Pozor: tlačítko musí být
  nejdřív `scrollIntoViewIfNeeded()` – mimo viewport vrací null.
- **Kontrast WCAG**: luminance z `getComputedStyle().color` vs. podklad karty/hero
  (pomocné funkce lum/ratio); cíl ≥ 4.5:1, reálně 11–19:1.
- **Touch cíle**: při `pointer: coarse` (vytvoř kontext `browser.newContext({hasTouch:true})`
  a namockuj na něm – routy jsou per-kontext!) musí mít `.btn--sm`, `.nav-toggle`,
  `.chip`, `.qty button`, `.pagination button` min 44 px.
- **Přístupnost**: první `Tab` → focus na `.skip-link`; `:focus-visible` outline 2 px;
  `emulateMedia({reducedMotion:'reduce'})` → transition/animation duration ~0.
- **Filtry z URL**: `/?q=…` chip „Hledané: …“ + prázdný stav `.state-box`
  („Žádný parfém neodpovídá filtrům“), `/?znacka=1` chip „Značka: Dior“,
  hero `.hero` se při filtrech/Page>1 skryje; `result-count` skloňuje
  („0 parfémů ve výběru“).
- **Konzole**: chyby musí být nulové krom záměrných negativních testů (409/401).

## Šablona mocku (zkráceně)
```js
await page.route('**/api/**', async (route) => {
  const path = new URL(route.request().url()).pathname.replace(/^\/api/, '');
  const ok = (o) => route.fulfill({status:200, contentType:'application/json', body: JSON.stringify(o)});
  if (path === '/health') return ok({status:'ok', db:'ok', db_check_ms:2});
  if (path === '/brands') return ok(/* … */);
  if (path === '/categories') return ok(/* … */);
  if (path === '/products') return ok({items:[…], total, page, page_size, pages});
  // detail / auth / cart / orders / admin podle potřeby
  return route.fulfill({status:404, contentType:'application/json', body:'{"detail":"mock"}'});
});
```
Pozor na Windows cesty v kódu uvnitř `code` řetězce – používej lomky dopředu
(`C:/Users/…`), jinak `\x` v cestě rozloží escape sequence a vyhodí to
`Invalid hexadecimal escape sequence`.

## Co mock obsahuje
20 parfémů / 8 značek / 6 kategorií podle dumpu (název, cena, sklad, hodnocení,
`znacka_nazev`, `kategorie_nazev`, `urceni`); `/shipping` 4 způsoby; auth
login/register/me; CRUD košíku; objednávky + administrace (`/admin/orders`,
PATCH status). Stav mockovaného běhu žije jen v paměti stránky.
