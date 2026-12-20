# PROJECT_STATUS – aktuální stav (k verzi 1.0.1, 2026-12-20)

Stav označený **VERIFIED** byl ověřen strojem na tomto stroji nebo v CI;
**NOT VERIFIED** znamená, že to zatím nebylo změřeno; **FAILED/PENDING** jsou
přiznané dluhy.

## Git a release
- Hlavní větev `main` @ `b34006e` = **v1.0.0 nasazeno** na `https://eshop.kube.sspu-opava.cz/` (GHCR obrazy, release na GitHubu, health JSON `{"status":"ok","db":"ok","db_check_ms":…}`).
- Větev `fix/v1.0.1` obsahuje opravy verze 1.0.1 (viz CHANGELOG) – **publikována jako Pull Request do `main`, čeká na review a merge; produkce zatím běží na 1.0.0.**
- `docs/original/` nezměněno.

## Testy (VERIFIED na izolované MySQL 8.4.2, 2026-12-20)
- **Unit (SQLite, in-memory)**: `pytest -q` → **118 passed, 13 skipped** (12 integrace + 1 konkurenční test se skipuje bez MySQL). Pokrytí 92 % (pytest-cov, lokální).
- **Integrace (skutečná MySQL 8.4.2, port 13306, izolovaně)**: `pytest -m integration` s `TEST_MYSQL_URL` → **13 passed** na čerstvé kopii školního dumpu (`qa_int`): 12 auditních (tabulky, počty, joins, součty objednávek) + **1 nový regresní test souběžného storna** `test_dva_soubtezni_storna_vrati_zasobu_prave_jednou` – dvě vlákna volají `update_status` přes barrier; výsledek: právě jeden 200 + jeden 409, právě jeden ledger `vraceni`, zásoba +1 jen jednou, jedna historie, platba `odmitnuta`.
- **Frontend build**: `npm.cmd run build` (tsc --noEmit + vite) → **bez chyb**, 66 modulů, CSS 21.9 kB, JS 320 kB (gzip 99 kB).
- **Playwright E2E (prohlížeč, desktop 1280×800 + mobil 390×844, 2026-12-20)** – vše VERIFIED:
  - klik na „Do košíku“ na kartě → badge 1, URL zůstává `/` (P0 overlay fix);
  - `/docs` přes Vite proxy → Swagger UI (titulek „E-shop s parfémy – API - Swagger UI“);
  - prázdná registrace → 4 chyby pod poli + fokus na `#reg-jmeno`;
  - špatný e-mail + slabé heslo → vlastní hlášky per-field + `aria-invalid` na `#reg-email`/`#reg-heslo`; přepínač hesla `password↔text`;
  - duplicitní registrace → 409 chybová hláška pod polem e-mail + fokus;
  - špatné heslo u přihlášení → obecná hláška (hodnoty zůstávají v poli);
  - nákupní koloběh: prázdná adresa checkoutu → 3 chyby + fokus na `#co-ulice`; odhad dodání skloňován („~1 den“, „~2 dny“); UUID klíč v UI nenalezen (hasUuid=false); validní adresa → objednávka #14 + banner „Vaše objednávka #14 byla úspěšně vytvořena“;
  - administrace: storno #14 → pill „Stornována“, historie „Nová → Stornována“, koncový stav blokuje další změny;
  - zákaznická historie: #14 „Stornována“, „1 kus“ (skloňováno); sklad Bright Crystal po stornu „skladem 13 kusů“ (13→12→13, jednorázový návrat);
  - 404: žádné `a button` (validní HTML), odkaz „← Zpět na katalog“;
  - **console errors: jen 2 – obě záměrné (409 duplicitní registrace, 401 špatné heslo); žádná JS chyba.**
- Screenshoty důkazů: `e2e-v101-01…05` (výchozí adresář Playwright MCP).

## Prostředí / známé rozdíly
- Lokální venv je **Python 3.14**, produkční image je **3.12** – testováno na 3.14, v image běží 3.12; CI běží na 3.12. Pro shodu prostředí spusť testy v docker image backendu.
- MySQL pro testy je izolovaná instance na 13306 (ne školská, ne produkční); po skončení byla zastavena. QA databáze `eshop_parfemy`, `qa_int`, `qa_conc*`, `qa_empty` jsou jen lokální.
- `alembic check` hlásí drobný drift (indexy/jména constraintů, viz FAZE 1 audit) – zatím ponecháno, žádná data tím nejsou ohrožena.

## Přiznané dluhy (neblokující demo)
- **Downgrade chain** revize 0002/0003 není plně sestavitelný pozpátku (P1 z auditu FAZE 1) – upgrade cesty jsou ověřeny; downgrade se nepoužívá.
- **422 detail echo** – u neznámých validačních chyb může pydantic echoed `input` v `detail` (P2-2 z auditu); frontend syrový detail nikdy nezobrazuje, jen mapuje pole.
- **JWT secret per-process default** – při 2+ replikách bez nastaveného secret tokeny občasně vyprší (P2-3 z auditu); školní overlay nasazuje 1 repliku + explicitní Secret.
- **Reset hesla e-mailem** chybí (SMTP školy) – roadmapa v1.2.0.
- Token v `sessionStorage` (XSS expozice) – designové rozhodnutí dema, dokumentováno.
- pytest-cov zůstal jen v lokálním venv (není v `requirements.txt`) – záměrně.

## Co NENÍ ověřeno (NOT VERIFIED)
- Školní cluster aktuálně nedostupný z tohoto stroje – deploy v1.0.1 na cluster neověřen (v1.0.0 byl nasazen a zdravý při nasazení).
- Zátěžové/penetrační testy.
