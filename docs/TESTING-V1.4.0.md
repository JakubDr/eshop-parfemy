# TESTING-V1.4.0 – opakovatelné ověření zákaznické fronty (fáze 8C)

Aktuální [ověření 8E a spuštění 76 testů](SECURITY-V1.4.0.md#ověření) vyžaduje
nové izolované schéma se dvěma dalšími službami, zapnutou simulaci
a režim `MAIL_MODE=test` s místní adresou `PUBLIC_URL`.
Níže je historická sada 8C.

Datum ověření: 23. 12. 2026. Větev `feature/velora-customer-v1.4.0`
(HEAD `a702fd3`), kód hlásí 1.3.0 – vydání neproběhlo (tag ani nasazení
nebylo provedeno, vyžaduje souhlas člověka).

Tento dokument popisuje **novou opakovatelnou testovací sadu** (E2E + DB
konzistence), která byla vytvořena bez zásahu do aplikačního kódu. Nalezené
skutečné chyby jsou jen zdokumentované (žádné opravy kódu).

## Co se testovalo

| Skupina | Soubory | Testů | Rozlišení |
|---|---|---|---|
| A – katalog | `qa/tests/catalog.spec.ts` | 7 | 1440×900 |
| B – účet | `qa/tests/account.spec.ts` | 7 | 1440×900 |
| C – nákup | `qa/tests/purchase.spec.ts` | 4 | 1440×900 |
| D – mobil | `qa/tests/mobile.spec.ts` | 7 | 390×844 |
| Negativní formuláře (PSČ, telefon, jména, adresy, množství) | `qa/tests/negative-forms.spec.ts` | 41 | 1440×900 |
| Konzistence dat na skutečné MySQL (6 scénářů níže) | `backend/tests/test_mysql_consistence_v140.py` | 6 | – |

Scénáře DB konzistence (malé řízené testy, ne zátěž):

1. Souběh dvou odeslání téhož košíku se stejným idempotencčním klíčem →
   právě jedna objednávka, jedna platba, jeden prodej, košík vyprázdněn.
2. Poslední kus – dva zákazníci současně: právě jeden uspěje, druhý 409,
   zásoba nikdy nesmí jít do záporných čísel.
3. Historická cena objednávky prezije zvýšení katalogové ceny; košík naopak
   sleduje katalog živě.
4. Evidence ceny dopravy v objednávce je snapshot – změna sazby nepřejde
   historii, nová objednávka užije novou cenu.
5. Soulad skladu a ledgeru (`skladem = počátek + Σ podepsaných pohybů`,
   souhrn `stav_po` sedí na každém řádku ledgeru).
6. Dvojité storno téže objednávky: druhé dostane 409, zboží se vrátí jen
   jednou, v historii i ledgeru je zapsáno právě jednou.

## Výsledky (23. 12. 2026)

- **Playwright: 66/66 PROŠLO** (59 desktop + 7 mobil; chyby v konzole žádné,
  přetečení žádné, trefné plochy na mobilu ověřeny).
- **Nový modul konzistence: 6/6 PROŠLO** na MySQL 8.4.2.
- **Regresní audit nad čerstvým školním dumpem: 21/21 PROŠLO**
  (`test_mysql_integration.py` 10 + `test_mysql_concurrency.py` 5 +
  nový modul 6) – viz Nálezy č. 1 ohledně cílové DB auditu.
- `tsc --noEmit` v `qa/` čistý.

## Prostředí a izolace (žádný zásah do produkce ani školní infrastruktury)

- Vlastní stack: API `uvicorn` na `127.0.0.1:8011` (DB `qa_v140_e2e`),
  web `vite` na `localhost:5183` (proxy na 8011). Původní instance
  :8001/:5173 zůstaly nedotčeny.
- `qa/` je separátní npm projekt (`@playwright/test@1.66.1`, `mysql2`) –
  závislosti `frontend/` se nezměnily.
- Všechna data jsou syntetická (popisky „Syntetický…“); skripty mají
  guardy: cílová DB musí sedět na `127.0.0.1:13306` a jméno musí začínat
  `qa_v140` (respektive `qa_v140_audit_`); produkční adresy i jména jako
  `eshop_parfemy`/`qa_v140`/`qa_int`/… jsou zamítnuta.
- Dočasné DB (`qa_v140_kc_*`, `qa_v140_audit_*`, `qa_conc_*`) testy samy
  uklidí – po dokončení nezůstala žádná (zkontrolováno `SHOW DATABASES`).
- `JWT_SECRET` QA stacku je záměrně prázdný (vývojový režim); hesla se
  nikam nevypisují. Artefakty (`artifacts/qa-v1.4.0/`) jsou gitignore.

## Jak opakovat

Z kořenové složky (PowerShell 5.1 – `npm.cmd`, žádné `&&`, `git --no-pager`):

```powershell
# 1) zásobní DB + spuštění stacku (API :8011, web :5183)
powershell -NoProfile -ExecutionPolicy Bypass -File qa\scripts\run-qa.ps1
# 2) E2E portfolio (66 testů)
cd qa; .\node_modules\.bin\playwright.cmd test --reporter=line; cd ..
# 3) DB konzistence (6 testů) – vyžaduje MySQL na 127.0.0.1:13306
$env:TEST_MYSQL_URL = "mysql+pymysql://root@127.0.0.1:13306/qa_v140_e2e"
cd backend; .venv\Scripts\python.exe -m pytest tests/test_mysql_consistence_v140.py -m integration -q; cd ..
# 4) audit nad čerstvým dumpem (21 testů) – skript si vytvoří vlastní dočasnou DB
$py = "backend\.venv\Scripts\python.exe"
$db = & $py qa\scripts\load-audit-db.py
$env:TEST_MYSQL_URL = "mysql+pymysql://root@127.0.0.1:13306/$db"
& $py -m pytest backend/tests/test_mysql_integration.py backend/tests/test_mysql_concurrency.py backend/tests/test_mysql_consistence_v140.py -m integration -q
& $py qa\scripts\load-audit-db.py --drop $db
# 5) zastavení stacku
powershell -NoProfile -ExecutionPolicy Bypass -File qa\scripts\stop-qa.ps1
```

## Nálezy (jen zdokumentováno, nic se neopravovalo v aplikaci)

Defekt **P0 ani P1 nebyl nalezen** – všechny zákaznické scenáře prošly a
žádná konzistence dat se neporušila. Zaznamenány pouze problémy okolí a
testovacího návrhu (P2):

1. **P2 – prostředí, ne kód:** sdílená DB `qa_v140` je stavově rozjetá
   (1 objednávka místo 12 ze školního dumpu; 22. 12. přitom podle
   [PROJECT_STATUS.md](PROJECT_STATUS.md) integrace prošla 15/15).
   Parametrické audity `test_row_counts` tudíž nad ní selhávají – nejsou
   vinou kódu, ale stavem sdílené DB. Ověření auditu proto musí proběhnout
   nad čerstvým dumpem ve vlastní dočasné DB (`qa\scripts\load-audit-db.py`,
   výsledek 21/21). Doporučení do budoucna: auditní testy si mají DB
   vytvořit/snapshoitovat samy, nespoléhat na sdílenou.
2. **P2 – past testů:** `Intl` formátování `cs-CZ` vkládá do částek
   neprázdný mezerník (NBSP), takže `toHaveText` s řetězcem selhává na
   jinak totožném textu. Sada to řeší helperem `textPole()` + normalizací
   bílých míst – aplikační chování je správně.
3. **Opraveno v 8D.** Validace i test používají správný čtvrtý pád
   „Zadejte ulici a číslo popisné.“
4. **P2 – poznámka ke spuštění:** PowerShell 5.1 čte `.ps1` jako CP1250,
   proto jsou QA skripty záměrně ASCII; stderr z `python`/`npm` se jeví jako
   `NativeCommandError` (varování o prázdném `JWT_SECRET` je záměrné).

## Co testováno nebylo (známá omezení)

- Platební brána chybí záměrně – platby jen stav `cekajici`/`odmitnuta`.
- Výdejní místa, e-maily a obnova hesla – mimo rozsah fáze 8C (viz
   PROJECT_STATUS).
- Mobil omezeno jen na 390×844 (iPhone 12 mini profil); jiné telefony testovány nebyly.
- Žádná zátěžová testování – souběh byl jen malý a řízený (2 až 3 vlákna).
- Vizuální regressní snímky se nepořizují (artefakty jsou dočasně v
  `artifacts/`, necommitují se).
