# HANDOVER – předání projektu bez předchozí konverzace

Tento soubor stačí přečíst a projekt je možné převzít. Popisuje co je hotovo,
jak vše spustit, jaké jsou pasti a co je třeba rozhodnout.

## 1) Co projekt je
Školní demonstrační e-shop s parfémy: FastAPI + MySQL (schema `eshop_parfemy`)
+ React SPA + Kubernetes. Detailní kontext a rozhodnutí: `docs/PROJECT_CONTEXT.md`,
aktuální stav a důkazy: `docs/PROJECT_STATUS.md`, historie změn: `CHANGELOG.md`,
pravidla práce: `AGENTS.md`.

## 2) Kde co najdeš
- `backend/` – FastAPI (`app/api/*` routy, `app/models.py`, `app/schemas.py`), Alembic (`alembic/`), testy (`tests/`).
- `frontend/` – React SPA (`src/pages/*`, `src/components/*`), styling `src/styles.css`, jazykové pomůcky `src/cz.ts`, validace `src/validation.ts`. Od 1.1.0 dále: `src/productVisuals.ts` (tvar+paleta flakonu podle `parfem_id`), `src/components/FlaconScene.tsx` + `ProductImage.tsx` (SVG kresba, záloha, `import.meta.glob` nad `src/assets/products/`), stránky `BrandsPage.tsx` (Značky) a `ProjectPage.tsx` (O projektu).
- `docs/PRODUCT_IMAGES.md` – seznam očekávaných názvů fotek (20 produktů); `frontend/src/assets/products/README.md` – pravidla vkládání. `artifacts/` je output ověřování (screenshoty), **v `.gitignore`**.
- `db/initdb/` – školní dump (9 tabulek + data). **`docs/original/` je nezměnitelné zadání.**
- `k8s/` + `deploy/student-cluster/` – manifesty; `backend/k8s_migrate.sh` – migrační Job.
- `.github/workflows/ci.yml` – CI (lint, unit, integrace na MySQL 8.4, obrazy, deploy).
- `analyza-kvalita-f1.md` – audit kvality FAZE 1 (untracked, ponechán jako podklad).

## 3) Jak spustit lokálně (bez Dockeru)
1. MySQL: vlastní instance (nebo Docker Compose `docker compose up -d db`).
2. Backend: `cd backend` → `.venv\Scripts\python.exe -m uvicorn app.main:app --port 8001`
   s proměnnými `DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD` (viz `app/config.py`)
   a `JWT_SECRET_KEY` (bez ní se generuje dočasný – tokeny přežijí jen běh procesu).
3. Frontend: `cd frontend` → `npm.cmd run dev` (port 5173, proxy `/api`, `/docs`, `/openapi.json` na `VITE_API_PROXY`, default `http://localhost:8001`).
4. Školní data + migrace: nahraj dump do prázdné DB, pak `alembic stamp 0001_baseline` a `alembic upgrade head` (příručka `docs/migrations.md`). **Nikdy `stamp head` do DB bez povědomí o obsahu.**

## 4) Jak ověřit
- `cd backend && .venv\Scripts\python.exe -m pytest -q` → unit (SQLite).
- `pytest -m integration` s `TEST_MYSQL_URL=mysql+pymysql://…@127.0.0.1:13306/<db>` → audit + souběžné storno.
- `cd frontend && npm.cmd run build` → typy + build.
- UI ověření: Playwright MCP (scénáře: registrace chyby → úspěch, nákupní koloběh, admin storno, mobil 390×844, console errors).

## 5) Pasti, které jsem už zaplatil za tebe
- **PowerShell 5.1**: stderr z `npm`/`git` vypadá jako chyba (`NativeCommandError`) – rozhoduj podle textu, ne podle exit kódu; `npm` volat jako `npm.cmd`; ve stringech nepoužívat `"$var:"` (parsuje se jako drive).
- **SQLite neumí `FOR UPDATE`** – unit testy zámek ignorují; souběžnost ověřuje jen `test_mysql_concurrency.py` na MySQL.
- **Integrační testy očekávají čistou kopii dumpu** – na znečištěné DB (testovací účty/objednávky) počty nesedí. Vytvoř si vlastní DB (`qa_int` z dumpu) nebo použij vlastní `TEST_MYSQL_URL`; nový konkurenční test si tvoří vlastní dočasnou DB.
- **`alembic check` hlásí drift** – známý, neblokuje.
- **Verze** – `main.py`, `package.json` a `k8s newTag` musí sedět spolu. Na `main` je **1.0.1** (k8s tag `1.0.1`); na větvi `feature/velora-v1.1.0` je **1.1.0** – tag nasazení se mění až při release.
- **Překryv tlačítko↔odkaz na kartě** je křehký – zafixováno v 1.0.1 (`z-index`), při redesignu v 1.1.0 udrženo; při dalších úpravách karet měř `elementFromPoint` ve středu tlačítka (viz `docs/WORK_PROGRESS.md`).
- **Redesign 1.1.0 je čistě frontendový** – API, obchodní logika, schéma i migrace se nedotkly. Fotky produktů vyžadují v budoucnu vlastní Alembic revizi (`parfem_foto`) – dosud záměrně ne.
- **Tajné hodnoty nikdy do kódu/commitů/logů**; e-maily v backend logách se maskují.
- **KUBECONFIG školního clusteru** je mimo repozitář (v `~/.kube/config/`); jeho obsah nikdy nikam neukládat.
- Lokální venv Python 3.14 vs image 3.12 – při sporu ověřuj v image.

## 6) Co jsem dělal naposledy (FAZE 1 + FAZE 2 + FAZE 4)
- FAZE 1: kompletní audit kvality → `analyza-kvalita-f1.md` (nalézky P0–P2, doporučení).
- FAZE 2 (větev `fix/v1.0.1`): P0 opravy (overlay karet, docs proxy, souběžné storno + regresní test, maskování e-mailů, dokumentace nasazení), P1 per-field validace + české UX + nákupní koloběh, projektová paměť (tyto soubory). Všechna ověření viz `docs/PROJECT_STATUS.md`.
- FAZE 4 (větev `feature/velora-v1.1.0`, 2026-12-21): **redesign VELORA** – paleta/typografie, hlavička s vyhledáváním, hero kampaň, karty na světlé scéně, patička, skip-link, demo pruh; **vizualizace produktů** (8 tvarů flakonu × 7 palet, připravenost na fotografie přes `import.meta.glob`); stránky **Značky** a **O projektu**; přístupnost (focus, touch 44 px, reduced-motion). Bez zásahu do API/schématu. Ověřeno `npm run build`, `pytest -q` (118/13) a Playwright s mock API na 5 rozlišeních (24 screenshotů v `artifacts/`, nekommitují se). Deník: `docs/WORK_PROGRESS.md`.

## 7) Očekávaná rozhodnutí nového vlastníka
1. ~~Schválit merge `fix/v1.0.1` → `main` + release + nasazení~~ – **provedeno** (PR #2/#3, `main` @ `1904e51`).
2. Schválit **merge `feature/velora-v1.1.0` → `main` + push + release v1.1.0 + nasazení** (bez schválení člověka se nic netlačí).
3. Po nasazení ověřit produkci (`/api/health`, E2E na clusteru, mobil + desktop).
4. Rozhodnout o **fotografiích produktů** (licence + nahrávací pipeline + tabulka `parfem_foto` přes Alembic) – dosud se kreslí SVG; viz `docs/PRODUCT_IMAGES.md`.
5. Vybrat další fázi podle `docs/ROADMAP.md` (v1.2.0 administrace + fotky, v1.3.0 analytics + ER diagram).
6. Vyřešit dluhy: downgrade chain, alembic drift, testy v image, P2 z auditu.
