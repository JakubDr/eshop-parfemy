# WORK_PROGRESS – průběžný stav práce (FÁZE 4, příprava v1.1.0)

Tento soubor je pracovní deník autonomní session. Průběžně se aktualizuje.
Rozlišujeme stavy: **VERIFIED** / **IMPLEMENTED** / **FAILED** / **BLOCKED** / **NOT VERIFIED**.

## Zahájení session
- Systémový čas na začátku: **2026-12-21 06:42** (středoevropský čas stroje).
- Repozitář: `JakubDr/eshop-parfemy` (správně).
- Pracovní větev: `feature/velora-v1.1.0` (vytvořena z `main` @ `1904e51`, čistý strom).
- Produkční verze: **v1.0.1** (nasazena). Lokální vývojová větev míří na **v1.1.0** (zatím nenasazeno).
- Prostředí: `node_modules` + `backend/.venv` přítomny. **Docker chybí, MySQL (13306/3306) neběží** → lokální backend proti reálné DB nelze spustit. Testování proběhne přes `vite preview` + Playwright s mockovaným API (syntetická data). Produkce se nepoužívá.

## Rozsah (prioritizovaný)
1. Etapa A – profesionální redesign VELORA (nejvyšší priorita)
2. Etapa B – podpora produktových obrázků (SVG ilustrace + připravenost na fotografie)
3. Etapa C – kompletní česká korektura
4. Etapa D – uživatelský komfort (stavy, přístupnost, prefers-reduced-motion)
5. Etapa F – automatizované ověření + screenshoty
6. Etapa G – dokumentace + OpenCode Skills
7. Etapa E – stránka O projektu (do hlavičky patří odkaz, proto vznikne)

## Stav etap
| Etapa | Stav | Poznámka |
|---|---|---|
| A – redesign | **VERIFIED** (místy) | build prošel; Playwright ověřilo hlavičku, hero, mřížku 1–4 sloupce, překryv tlačítka, kontrast, focus, patičku. Zbytek (detailní CSS ladění) IMPLEMENTED. |
| B – obrázky | **VERIFIED (pipeline)** / fotky NOT VERIFIED | SVG záloha + `import.meta.glob` ověřeno dočasným testovacím souborem (načten `<img>`, zbývajících 19 produktů kreslí SVG); skutečné fotografie dosud neexistují. |
| C – korektura | **VERIFIED** | všechny české řetězce stránek zkontrolovány (skloňování, vykání, diakritika, elipsy); anglický nadpis „Checkout“ nahrazen češtinou „Dokončení nákupu“ |
| D – komfort | **VERIFIED** | skip-link jako první fokus, `:focus-visible` 2 px, touch-cíle ≥ 44 px při `pointer: coarse`, `prefers-reduced-motion` respektován, prázdný stav katalogu + chipy z URL. |
| E – O projektu | **VERIFIED** (místy) | stránka vykreslena (Playwright), data agregací z API; agregovaná čísla závisí na API (v ověření mocknuto). |
| F – testy | **VERIFIED** | viz níže „Ověření“. |
| G – dokumentace | **IMPLEMENTED** | probíhá právě teď (CHANGELOG, STATUS, HANDOVER, ROADMAP, REPORT, Skills). |

## Poslední ověřený stav
- `main` @ `1904e51` (v1.0.1) – předchozí session, ověřeno buildem + E2E (viz `docs/PROJECT_STATUS.md`).
- Zde: commity na `feature/velora-v1.1.0` – viz chronologický záznam.

## Ověření (Etapa F)
Metoda: `vite preview` (slouží `dist/`) + Playwright MCP s mockovaným API
(syntetická data odvozená od školního dumpu – jména značek, kategorií, 20 parfémů,
ceny, zásoby). Žádná reálná DB ani produkce se nedotkla. Screenshoty:
`artifacts/velora-v1.1.0/` (41 souborů, **nekommitují se** – viz `.gitignore`).

| Kontrola | Výsledek |
|---|---|
| `npm run build` (tsc + vite) | ✅ VERIFIED – 0 chyb, 70 modulů, CSS 34,7 kB, JS 343,6 kB |
| Backend `pytest -q` (SQLite unit) | ✅ VERIFIED – 118 passed, 13 skipped (integrace vyžadují MySQL) |
| Backend `pytest -m integration` | ⚠️ NOT VERIFIED – `TEST_MYSQL_URL` není k dispozici (Docker/MySQL neběží) |
| Desktop 1920×1080 – katalog | ✅ VERIFIED – 4 sloupce, hero „Síla soumraku“, 12 karet, přetečení 0 |
| Překryv tlačítka „Do košíku“ (fix z 1.0.1) | ✅ VERIFIED – střed tlačítka = `BUTTON` (ne odkaz karty), desktop i mobil |
| Kontrast (WCAG) | ✅ VERIFIED – název karta/podklad 15,9:1, cena 11,4:1, hero 18,7:1 (vše >> AA 4,5:1) |
| Focus prstenec | ✅ VERIFIED – `:focus-visible` 2 px gold; první Tab = skip-link „Přeskočit na obsah“ |
| Mobil 390×844 | ✅ VERIFIED – 1 sloupec, přetečení 0, hero 535 px, menu toggle 44×44, menu se 6 odkazy |
| Mobil 360×800 | ✅ VERIFIED – 1 sloupec, přetečení 0 |
| Tablet 768×1024 | ✅ VERIFIED – 3 sloupce, přetečení 0, toggle viditelný |
| Laptop 1366×768 | ✅ VERIFIED – 4 sloupce, přetečení 0, desktopová navigace |
| Detail produktu mobil 390 | ✅ VERIFIED – přetečení 0 |
| Touch-cíle při `pointer: coarse` | ✅ VERIFIED – tlačítko na kartě 44 px (vyhledáno v dotykovém kontextu) |
| `prefers-reduced-motion: reduce` | ✅ VERIFIED – animace i přechody svedeny na ~0 ms |
| Filtry čtené z URL + chipy | ✅ VERIFIED – `?q=…` chip „Hledané: …“, `?znacka=1` chip „Značka: Dior“, hero se skryje, „0 parfémů ve výběru“ (správné skloňování) |
| Prázdný stav katalogu | ✅ VERIFIED – „Žádný parfém neodpovídá filtrům“ + hint |
| Koloběh nákupem (UI) | ✅ VERIFIED – přihlášení přes formulář → detail → Do košíku → košík → checkout → potvrzení objednávky (synteticky) |
| Administrace (UI) | ✅ VERIFIED – 4 řádky, přechody stavů „→ Odeslána / → Stornována“ |
| Stránka Značky | ✅ VERIFIED – 8 karet značek |
| Stránka O projektu | ✅ VERIFIED – vykreslena (Playwright), bez chyb konzole |
| 404 stránka | ✅ VERIFIED – hláška + odkaz zpět, validní HTML |
| Chyby konzole při procházení | ✅ VERIFIED – 0 chyb (krom záměrně mocknutých 404 odpovědí) |
| Stránkování přes „další →“ | ✅ VERIFIED – `?page=2`, 8 karet, hero se na stránce 2 skryje |
| Hledání z hlavičky | ✅ VERIFIED – Enter → `/?q=chanel`, 3 karty, chip „Hledané: chanel“ |
| Odkaz Značky → filtrovaný katalog | ✅ VERIFIED – `a.brand-card` → `/?znacka=1`, 3 karty |
| Tvarová distinctnost flakonů | ✅ VERIFIED – 8 různých těl mezi 20 produkty (clusters 5/4/3/3/3/2/1/1) |
| Foto-pipeline (dočasný testovací soubor) | ✅ VERIFIED – `import.meta.glob` načte `<img>` (hero, karta, detail; alt správný), zbývajících 19 produktů zůstává na SVG; testovací soubor smazán, build zpět na 343,6 kB |
| Mobilní checkout 390 | ✅ VERIFIED – přetečení 0, formulář dostupný (screenshot 26) |
| Vložení skutečné fotografie | ⚠️ NOT VERIFIED – žádná fotografie k dispozici; postup popsán v `docs/PRODUCT_IMAGES.md` |
| Nasazení v1.1.0 | ⛔ NOT DONE – nasazení vyžaduje souhlas člověka (AGENTS.md) |

## Záznam změn (chronologicky)
- 06:42 – převzaty dokumenty (AGENTS, README, HANDOVER, PROJECT_STATUS, ROADMAP, CHANGELOG, PROJECT_CONTEXT); ověřen git stav; vytvořena větev `feature/velora-v1.1.0`.
- 06:45–07:05 – Etapa A: přepsány `styles.css` (paleta VELORA, typografie, hlavička, karty, detail, mobilní menu, skeletony, patička), `Logo.tsx`, `Header.tsx`, `ProductCard.tsx`, `ProductDetailPage.tsx` (+ související vůně), `CatalogPage.tsx` (hero kampaň, filtry z URL, chipy, skeletony).
- 07:05–07:15 – Etapa B: `productVisuals.ts` (8 tvarů flakonu × 7 palet, mapování podle `parfem_id`), `FlaconScene.tsx`, `ProductImage.tsx` (`import.meta.glob` + záloha SVG), `README.md` ke složce fotek.
- 07:15–07:20 – Etapa E: stránky `Značky` (`BrandsPage.tsx`) a `O projektu` (`ProjectPage.tsx` – zadání, ER model, 9 entit, mezilehlá tabulka položek, jádro × nadstavba, architektura, technologie, GitHub, AI transparentnost). `App.tsx`: routy, skip-link, demo pruh, patička. Odstraněn badge API/DB z hlavičky (`ApiStatusBadge.tsx` smazán) a starý `FlaconPlaceholder.tsx`.
- 07:20 – build poprvé prošel po opravách (chybějící import `Link`, nepoužité symboly).
- 07:20–07:30 – Etapa F: Playwright ověření na 5 rozlišeních + koloběh nákupem + administrace + 404 + chipy + prázdný stav (24 screenshotů).
- 07:30 – drobné korektury textu (hlavička katalogu, nadpis sekce) + touch-cíle `.nav-toggle` na 44 px.
- 07:32 – commit `7e28ec2` „feat(frontend): redesign VELORA – prémiová vizuální identita a podpora obrázků“ (19 souborů, +1788/−571). `artifacts/` přidáno do `.gitignore`.
- 07:33 – `pytest -q` v `backend/`: 118 passed, 13 skipped (backend logika nedotčena).
- 07:35 – vytvořen `docs/PRODUCT_IMAGES.md` (20 očekávaných souborů); verze sladěny na **1.1.0** (`frontend/package.json`, `backend/app/main.py` + titulek API „VELORA – API parfumerie“).
- 07:36 – `pytest -q` po změně verze: 118 passed, 13 skipped (backend nedotčen kromě metadata).
- 07:40–07:55 – dokumentace: `CHANGELOG.md` (1.1.0), `docs/PROJECT_STATUS.md` (stav k 1.1.0 + historie), `docs/HANDOVER.md` (FAZE 4), `docs/ROADMAP.md` (1.1.0 hotovo; fotky přesunuty do 1.2.0), `docs/REPORT-VELORA-v1.1.0.md`, `docs/PRODUCT_IMAGES.md`; vytvořeny dovednosti `.opencode/skills/{velora-dev, velora-verify, velora-product-images}`.
- 07:55 – commit `2c32f7e` „chore(release): verze 1.1.0 + dokumentace redesignu VELORA a OpenCode Skills“ (12 souborů, +461/−32).
- 07:55–08:05 – hlubší ověření Etapy F: stránkování (`?page=2`, hero skryt), hledání z hlavičky (`/?q=chanel` + chip), odkaz Značky→katalog (`/?znacka=1`), distinctnost 8 těl flakonů mezi 20 produkty, mobilní checkout (přetečení 0), korektura textu Značky („jejichž“), otestován foto-pipeline dočasným `1-dior-sauvage-edp.svg` (načten `<img>` v hero/kartě/detailu, 19 karet zůstalo na SVG) a soubor znovu smazán – build zpět na 343,61 kB. Screenshoty 25–28.
- 08:05–08:20 – splněna zásada „bez externích závislostí“: odstraněny Google Fonts `<link>` z `index.html`, proměnné `--font-serif`/`--font-sans` nastaveny na čistě lokální stack (Didot/Georgia/Times; system-ui/Segoe/Roboto). Playwright: 0 externích požadavků, serif se kreslí z lokálního písma, přetečení 0, screenshot 29.
- 08:20–08:35 – Etapa C dokončena: projity všechny české řetězce stránek (skloňování, vykání, diakritika, elipsy „…“ konzistentní, žádné dvojmezery); anglický nadpis „Checkout“ nahrazen „Dokončení nákupu“ (oba výskyty), cesta `/checkout` beze změny. Screenshot 30.
- 08:35 – náprava: PowerShell round-trip (`Get-Content`/`Set-Content`) PS 5.1 zkorumpoval diakritiku ve 4 dokumentech (double-encoding); dokumenty obnoveny z `git checkout`, opravy znovu aplikovány editorovým nástrojem. Pravidlo do budoucna: české soubory nikdy nepřepisovat PowerShell round-tripem.
- 08:40–09:00 – celková dokumentační synchronizace na 1.1.0: `README.md` (titulek VELORA, stav 1.0.1 nasazeno + 1.1.0 na větvi, sekce 1.1.0, tabulka dokumentů, příkazy tagů), `docs/PROJECT_CONTEXT.md` (+řádek 1.1.0, poznámka o verzi), `docs/github.md` (větve), `docs/release-checklist.md` (§11 pro 1.1.0 + §10 přeřazen, skip 13), `docs/deployment.md` (manifesty aplikovány, příklad tagu v1.1.0).
- 09:00–09:30 – mobilní screenshotová řada 31–38 (390×844): Značky, O projektu, Přihlášení, Registrace, prázdný Košík, prázdné Objednávky, 404 – všude přetečení 0. Ověřen hostovský tok: klik „Do košíku“ bez přihlášení → redirect na `/prihlaseni` (stavově, bez ztráty stránky), po přihlášení návrat na `/produkt/1`, přídavek proběhne („Přidáno 1 kus do košíku“, badge 1). Zjištěna drobná logická chyba hero: pevný slogan „Síla soumraku“ patřil i fallback produktu → titulek kini dynamický (jen u Dior Sauvage, jinak název vůně). Ověřeno obě větvě (Dior „Síla soumraku“ / fallback „Paris-Edimbourg“), screenshot 39. Build 343,65 kB.
- 09:30–10:10 – závěrečné čisté ověření na čerstvé stránce (`context().newPage()`, čistý console-log): nejdřív se jevil „crash“ `Cannot read properties of undefined (reading 'split')` – příčina NENÍ v aplikaci, ale v mém mocku: `Object.assign({}, P, …)` kde `P` je POLE, zkopíruje index `"0"` místo polí produktu → hero payload přišel bez `znacka_nazev`/`parfem_id` → `brandInitials(undefined)` crashne. Po nápravě mocku (objekt, ne pole) aplikace jede čistě. Při opravě odhalen REÁLNÝ responzivní bug: hostovská hlavička (`header__guest` → tlačítka „Přihlásit“ + „Registrace“) přetékala o 65 px na šířce 390 (dřívějších „0“ bylo proto, že screenshoty 31–38 běžely již přihlášené – token z předchozího login-kroku). Fix: pod 480 px skryta hostovská tlačítka, do hamburger menu přidány odkazy „Přihlásit se“/„Registrace“ (`.nav-auth`, jen pro hosta); přihlášený zůstává s „Odhlasit“. Playwright na čerstvé stránce: host přetečení 0 na 360/390/480, menu obsahuje přihlášení+registraci; authed přetečení 0, menu obsahuje „Moje objednávky“ (ne přihlášení); desktop host tlačítka ponechána. Screenshoty 40–41. Build 343,91 kB.

## FAZE 4B – znovuověření na skutečném backendu + MySQL a uživ. texty (2026-12-21, odpoledne)

**Cíle**: ověřit v1.1.0 proti skutečnému FastAPI + MySQL (žádný mock), přepsat
zákaznické chybové hlášky do zákaznické češtiny a doladit mobilní UX nálezy
(sbalitelné filtry, náhledy zboží v košíku/souhrnu, compactní hero).

### Prostředí (dočasné, vše lokální)
- Portabilní MySQL 8.4.2 (`%TEMP%\opencode\mysql84`, port 13306, root bez hesla) –
  DB `qa_int` (integrační testy) a `qa_v110` (E2E: školní dump +
  `alembic stamp 0001_baseline` + `upgrade head`).
- Backend `uvicorn app.main:app` na 127.0.0.1:8001 (env `DB_*`, dočasné
  `JWT_SECRET_KEY` pouze v procesu – nikde uloženo nebylo).
- Frontend `vite` dev server na 5173 (proxy `/api` → 8001). Syntetické účty
  `browser.admin@example.com` / `browser.zak@example.com` + E2E registrace
  (QA data, heslo jen pro lokální testování).
- Playwright MCP; screenshoty → `artifacts/review-v1.1.0/` (22 souborů, nekommitují se).

### Změny (3 commity + dokumentace)
- `fix(backend)` – `orders.py`, `cart.py`, `products.py`: zákaznické `detail`
  texty přepsány na spisovnou češtinu na vykání; pryč interní pojmy
  (idempotency klíč, backend, API); stavová kódování i chování beze změny.
- `fix(frontend)` – `api.ts`, `App.tsx`, `LoginPage.tsx`, `ProjectPage.tsx`:
  sjednocené hlášky výpadku/timeoutu, pryč žargon „checkout“ a poznámky
  o backendu z košíku/souhrnu; role účtů vysvětleny zákaznicky (bez CLI);
  patička bez „relační databáze“ a odkaz na `/docs` přesunut do O projektu.
- `feat(frontend)` – `FilterBar.tsx`, `CartPage.tsx`, `CheckoutPage.tsx`,
  `styles.css`: sbalitelné mobilní filtry (`aria-expanded`, počet aktivních),
  miniatury zboží v košíku i souhrnu objednávky, compactní hero pod 480 px,
  dotykové cíle ≥ 44 px pro nákupní tlačítko při `pointer: coarse`.

### Výsledky ověření (VERIFIED)
| Kontrola | Výsledek |
|---|---|
| `pytest -q` (unit) | ✅ 118 passed, 13 skipped (po přepisu hlášek) |
| `pytest -m integration` (MySQL 8.4.2, `qa_int`) | ✅ 13 passed |
| API↔DB parity (zdraví, doprava, registrace, košík, objednávka, idempotency, admin detaily, historie, ledger, storno, množství, 404) | ✅ 24/24 PASS (skript `overeni_api_v110.py`) |
| DB invarianty (ledger exactly-once, `celkem = zboží + doprava` u všech 15 objednávek, seznam admin API vs DB, košík vs UI) | ✅ 11/11 PASS (skript `overeni_db_v110.py`) |
| Katalog/hledání/řazení/filtry/stránkování/prázdný stav (1920) | ✅ VERIFIED – shoda UI↔API u řazení i počtů, 0 chyb konzole |
| Registrace (4 per-field chyby, duplicitní e-mail), login (špatné heslo, přepínač), logout | ✅ VERIFIED – konzole jen záměrné 409/401 |
| Košík (náhledy, odebrání, zvýšení množství), objednávka #15 s dopravou, potvrzení, historie | ✅ VERIFIED – UI 13 149 Kč = 13 060 + 89 = API = DB |
| Administrace: seznam (15 řádků), detail #1 školní (5 189/109 Kč, bez NaN), detail #14 koncový stav, UI storno #15 + timeline | ✅ VERIFIED – ledger čistá změna 0, `vraceni` 2×, akce po stornu zmizí |
| Mobil 390×844: filtry sbalené/rozbalené (`aria-expanded`), hamburger menu + zavření po kliku, hledání přes filtry, košík, dokončení nákupu, O projektu | ✅ VERIFIED – přetečení 0 všude |
| Tablet 768×1024: 3 sloupce, filtry rozbalené, toggle skryté | ✅ VERIFIED – přetečení 0 |

### Klíčové nálezy
- „NaN Kč / špatné součty“ (screenshots 10, 13, 14 z mock session) se na
  skutečném backendu + MySQL **neobjevily** – backend počítá `celkova_cena =
  zboží + doprava` správně (změřeno na 15 objednávek včetně školních). Příčinou
  byl mock-harness minulé session, ne aplikace.
- Reálný UX dluh existedoval v textech (syrové `detail` z backendu, žargon) –
  přepsáno výše; chování API se nemění, testová assertování zachována.
- Nákupní tlačítko je v emulovaném desktopovém prohlížeči 42 px (pointer: fine);
  pravidlo ≥ 44 px platí pro `pointer: coarse` na touch zařízeních.
</think>

Přidám na konec WORK_PROGRESS novou sekci FAZE 4B.
<tool_call>
<function=edit>
<parameter=newString>
Build 343,91 kB.

## FAZE 4B – znovuověření na skutečném backendu + MySQL (2026-12-21, odpoledne)

**Cíle**: ověřit v1.1.0 proti skutečnému FastAPI + MySQL (žádný mock), přepsat
zákaznické chybové hlášky do zákaznické češtiny a doladit mobilní UX nálezy
(sbalitelné filtry, náhledy zboží v košíku/souhrnu, compactní hero).

### Prostředí (dočasné, vše lokální)
- Portabilní MySQL 8.4.2 (`%TEMP%\opencode\mysql84`, port 13306, root bez hesla) –
  DB `qa_int` (integrační testy) a `qa_v110` (E2E: školní dump +
  `alembic stamp 0001_baseline` + `upgrade head`).
- Backend `uvicorn app.main:app` na 127.0.0.1:8001 (env `DB_*`, dočasné
  `JWT_SECRET_KEY` pouze v procesu – nikde uloženo nebylo).
- Frontend `vite` dev server na 5173 (proxy `/api` → 8001). Syntetické účty
  `browser.admin@example.com` / `browser.zak@example.com` + E2E registrace
  (QA data, heslo jen pro lokální testování).
- Playwright MCP; screenshoty → `artifacts/review-v1.1.0/` (22 souborů, nekommitují se).

### Změny (3 commity + dokumentace)
- `fix(backend)` – `orders.py`, `cart.py`, `products.py`: zákaznické `detail`
  texty přepsány na spisovnou češtinu na vykání; pryč interní pojmy
  (idempotency klíč, backend, API); stavová kódování i chování beze změny.
- `fix(frontend)` – `api.ts`, `App.tsx`, `LoginPage.tsx`, `ProjectPage.tsx`:
  sjednocené hlášky výpadku/timeoutu, pryč žargon „checkout“ a poznámky
  o backendu z košíku/souhrnu; role účtů vysvětleny zákaznicky (bez CLI);
  patička bez „relační databáze“ a odkaz na `/docs` přesunut do O projektu.
- `feat(frontend)` – `FilterBar.tsx`, `CartPage.tsx`, `CheckoutPage.tsx`,
  `styles.css`: sbalitelné mobilní filtry (`aria-expanded`, počet aktivních),
  miniatury zboží v košíku i souhrnu objednávky, compactní hero pod 480 px,
  dotykové cíle ≥ 44 px pro nákupní tlačítko při `pointer: coarse`.

### Výsledky ověření (VERIFIED)
| Kontrola | Výsledek |
|---|---|
| `pytest -q` (unit) | ✅ 118 passed, 13 skipped (po přepisu hlášek) |
| `pytest -m integration` (MySQL 8.4.2, `qa_int`) | ✅ 13 passed |
| API↔DB parity (zdraví, doprava, registrace, košík, objednávka, idempotency, admin detaily, historie, ledger, storno, množství, 404) | ✅ 24/24 PASS (skript `overeni_api_v110.py`) |
| DB invarianty (ledger exactly-once, `celkem = zboží + doprava` u všech 15 objednávek, seznam admin API vs DB, košík vs UI) | ✅ 11/11 PASS (skript `overeni_db_v110.py`) |
| Katalog/hledání/řazení/filtry/stránkování/prázdný stav (1920) | ✅ VERIFIED – shoda UI↔API u řazení i počtů, 0 chyb konzole |
| Registrace (4 per-field chyby, duplicitní e-mail), login (špatné heslo, přepínač), logout | ✅ VERIFIED – konzole jen záměrné 409/401 |
| Košík (náhledy, odebrání, zvýšení množství), objednávka #15 s dopravou, potvrzení, historie | ✅ VERIFIED – UI 13 149 Kč = 13 060 + 89 = API = DB |
| Administrace: seznam (15 řádků), detail #1 školní (5 189/109 Kč, bez NaN), detail #14 koncový stav, UI storno #15 + timeline | ✅ VERIFIED – ledger čistá změna 0, `vraceni` 2×, akce po stornu zmizí |
| Mobil 390×844: filtry sbalené/rozbalené (`aria-expanded`), hamburger menu + zavření po kliku, hledání přes filtry, košík, dokončení nákupu, O projektu | ✅ VERIFIED – přetečení 0 všude |
| Tablet 768×1024: 3 sloupce, filtry rozbalené, toggle skryté | ✅ VERIFIED – přetečení 0 |

### Klíčové nálezy
- „NaN Kč / špatné součty“ (screenshots 10, 13, 14 z mock session) se na
  skutečném backendu + MySQL **neobjevily** – backend počítá `celkova_cena =
  zboží + doprava` správně (změřeno na 15 objednávek včetně školních). Příčinou
  byl mock-harness minulé session, ne aplikace.
- Reálný UX dluh existedoval v textech (syrové `detail` z backendu, žargon) –
  přepsáno výše; chování API se nemění, testová assertování zachována.
- Nákupní tlačítko je v emulovaném desktopovém prohlížeči 42 px (pointer: fine);
  pravidlo ≥ 44 px platí pro `pointer: coarse` na touch zařízeních.

## FAZE 7A – administrace 1.3.0 (2026-12-22, nevydáno)

**Cíle**: dokončit plnohodnotnou správu nad stávajícím schématem –
správa zákazníků, produktů a skladu, přehled a filtrované objednávky –
bez změny schématu, bez nových závislostí, vše česky a s backendem jako
jedinou autoritou.

### Prostředí (dočasné, vše lokální)
- Portabilní MySQL 8.4.2 (`%TEMP%\opencode\mysql84`, port 13306) –
  `qa_int` (integrace) a `qa_v130` (E2E: školní dump + `alembic stamp
  0001_baseline` + `upgrade head` + QA seed: admin + zákazník + objednávky
  #14–#16 s backdatovaným `vytvoreno`).
- Uvicorn na 127.0.0.1:8001 (env `DB_*`), vite dev server na 5173
  (`VITE_API_PROXY`), Playwright MCP; screenshoty → `artifacts/admin-v1.3.0/`
  (nekommitují se). QA hesla žila jen v dočasném skriptu a v chatu, nikdy
  ne v repozitáři.

### Změny (dva vývojové commity + tato dokumentace)
- `feat(admin)` – `admin_customers.py`, `admin_products.py`,
  `admin_dashboard.py`, `_search.py`, rozšířené `admin.py`, `schemas.py`,
  `main.py`: zákazníci (vyhledování, řazení obratem, deaktivace/aktivace
  rušící tokeny, stráž posledního admina), produkty (vyhledování, editace,
  nový produkt s počátečním příjmem, ruční zásoba jen přes ledger s
  povinným důvodem), přehled (karty + denní řada + rozdělení stavů),
  objednávky s `q`/`od`/`do`/`sort`. `test_admin_v130.py` +663 řádků.
- `feat(frontend)` – `AdminShell.tsx` + 7 stránek, `App.tsx` (routy
  `/admin/{prehled,objednavky,zakaznici,produkty,sklad}`, `produkty/novy`,
  redirect staré adresy), `api.ts` +189 řádků, `types.ts`, `styles.css`
  (taby, karty, badge nízká zásoba, pilulka neaktivní), `test_api_parity.py`
  +12 volání.

### Klíčová rozhodnutí
- Žádná migrace: vše se vejde do stávajících tabulek (`skladovy_pohyb`,
  `historie_objednavky`); ruční zásoba = `prijem`/`korekce` pohyb
  s povinným `důvod` ≥ 3 znaky.
- Přehled počítá tržby jen z `platba.stav = zaplacena`; storno nijak
  nepřepisuje historii ani zmrazené ceny starých objednávek.
- Deaktivace zákazníka = `uzivatel.aktivni = 0` + inkrementace token
  generace → jeho JWT okamžitě neplatí (ověřeno HTTP 403).
- Mazání zákazníka s historií rozhraní neumožňuje (cizí klíče + audit);
  smazání účtů bez nákupů zůstává CLI operací.

### Výsledky ověření (VERIFIED, 22. 12. večer)
| Kontrola | Výsledek |
|---|---|
| `pytest -q` (unit, SQLite) | ✅ 191 prošlo, 13 přeskočeno |
| `pytest -m integration` (MySQL 8.4.2, `qa_int`) | ✅ 13 prošlo |
| `npm.cmd run build` (tsc + vite) | ✅ prošlo |
| E2E objednávky – hledání/okno/řazení/reset (1440) | ✅ VERIFIED – 16→3→2→16, ceny sestupně |
| E2E přechody #14 + exactly-once vrácení do ledgeru | ✅ VERIFIED – jednorázový +2 ks, platba vrácena, koncový stav |
| E2E zákazníci – hledání, deaktivace 403, obnova 200 s tokenem | ✅ VERIFIED – zabití tokenů živě ověřeno |
| E2E produkty – hledání, ruční zásoba +5 s důvodem, nový produkt #21 | ✅ VERIFIED – ledger `prijem` záznamy sedí |
| E2E sklad ledger (10 pohybů, typy, důvody, odkazy) | ✅ VERIFIED |
| E2E nákupní regrese zákazník → objednávka #17 viditelná adminovi | ✅ VERIFIED – 2 859 Kč, košík vyprázdněn |
| Rozlišení 1440×900 / 768×1024 / 390×844 (5 admin stránek + menu) | ✅ VERIFIED – přetečení nulové, mobilní menu s odkazem Administrace |
| Chyby konzoly | ✅ nulové (záporné kódy jen ze záměrných testů) |

### Klíčové nálezy
- Tabulky ve školním dumpu mají singularní názvy (`objednavka`, `parfem`,
  `skladovy_pohyb`) – ověřovací SQL musí mířit na ně, ne na domnělé
  plurály (`objednavky`, `produkty`).
- V `qa_v130` je druhé aktivní admin konto (dump `#2` má neznámé heslo),
  proto UI test deaktivací mířil na zákaznický účet, nikdy ne na QA admina.
- Vytvoření objednávky přes API nezapisuje úvodní záznam do
  `historie_objednavky` (záznamy vznikají až při přechodech) – shodné
  chování jako ve 1.2.0, není to regrese.
- Texty administrace jsou česky na vykání, enuma se překládají přes
  mapy (`URCENI_LABEL` apod.), počty se skloňují (`cetnost`).
