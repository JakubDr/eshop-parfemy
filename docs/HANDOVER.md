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
- `frontend/` – React SPA (`src/pages/*`, `src/components/*`), styling `src/styles.css`, jazykové pomůcky `src/cz.ts`, validace `src/validation.ts`.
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
- **Verze** – `main.py`, `package.json` a `k8s newTag` musí sedět spolu (1.0.1).
- **Tajné hodnoty nikdy do kódu/commitů/logů**; e-maily v backend logách se maskují.
- **KUBECONFIG školního clusteru** je mimo repozitář (v `~/.kube/config/`); jeho obsah nikdy nikam neukládat.
- Lokální venv Python 3.14 vs image 3.12 – při sporu ověřuj v image.

## 6) Co jsem dělal naposledy (FAZE 1 + FAZE 2)
- FAZE 1: kompletní audit kvality → `analyza-kvalita-f1.md` (nalézky P0–P2, doporučení).
- FAZE 2 (větev `fix/v1.0.1`): P0 opravy (overlay karet, docs proxy, souběžné storno + regresní test, maskování e-mailů, dokumentace nasazení), P1 per-field validace + české UX + nákupní koloběh, projektová paměť (tyto soubory). Všechna ověření viz `docs/PROJECT_STATUS.md`.

## 7) Očekávaná rozhodnutí nového vlastníka
1. Schválit **merge `fix/v1.0.1` → `main` + push + release v1.0.1 + nasazení** (bez schválení se nic netlačí).
2. Po nasazení ověřit produkci (`/api/health`, E2E na clusteru).
3. Vybrat další fázi podle `docs/ROADMAP.md` (v1.1.0 redesign+fotky, v1.2.0 administrace, v1.3.0 analytics).
4. Vyřešit dluhy: downgrade chain, alembic drift, testy v image, P2 z auditu.
