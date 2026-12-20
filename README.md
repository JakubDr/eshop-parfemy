# E-shop s parfémy – `eshop-app`

Vývojový projekt vycházející ze školního databázového návrhu
(`docs/original/` – read-only archiv, SHA-256 ověřeno). Tři vrstvy:
**MySQL 8.4 → FastAPI → React/TS**.

> **Stav: VERZE 1.0.0 NASAZENA A OVĚŘENA (2026-12-20).** Aplikace běží na
> školním k3s clusteru `https://eshop.kube.sspu-opava.cz/` (node
> `sspu-worker-5`). CI je zelený (poslední běh `main` SUCCESS), obrazy jsou
> publikovány na GHCR a GitHub Release `v1.0.0` je publikován; DB zálohy
> běží denně přes CronJob uvnitř clusteru. Podrobnosti v sekci
> „Co je ověřeno (2026-12-20)“ níže.

## Co je hotovo

**Fáze 1 – katalog**
- Docker Compose (MySQL 8.4 + FastAPI + Vite), inicializace DB školním dumpem
- API katalog: filtry (značka, kategorie, koncentrace, určení, cena), řazení,
  stránkování; ORM SQLAlchemy 2.0, Pydantic v2
- React katalog + detail produktu (stavy načtení / chyba / prázdný výsledek)

**Fáze 2 – účty, košík, objednávky, správa**
- registrace a přihlášení: Argon2id + JWT (token žije v paměti + sessionStorage)
- trvalý košík v DB (UNIQUE kosík×parfém), transakční checkout s
  `SELECT ... FOR UPDATE` (MySQL) a idempotency klíčem proti duplicitě
- historie objednávek zákazníka, admin API (zatím objednávky – správa
  katalogu a zákazníků je ve plánu),
  CLI `python -m app.cli_create_admin` pro prvního admina
- skladový ledger `skladovy_pohyb` + audit přechodů stavu objednávky
- Alembic řetězec `0001_baseline → 0002_users_cart → 0003_stock_history`

**Fáze nasazení (pracovní balíček „Phase 3“ podle zadání školy) – DOKONČENO 2026-12-20, NASAZENO + OVĚŘENO**
- `backend/Dockerfile.prod` – uvicorn, neprivilegovaný uživatel, HEALTHCHECK
- `frontend/Dockerfile.prod` – vícestupňový build → `nginx-unprivileged`
  (SPA fallback + reverzní proxy na backend, konfigurovatelná env)
- `.github/workflows/ci.yml` – unit testy, MySQL integrace + **živá migrace
  Alembicem na dočasné MySQL**, typecheck + build, build Docker image
  (push na GHCR jen main/tag)
- `.github/workflows/release.yml` – tag `v*` → publikace na GHCR
- `k8s/` – Kustomize balík: Deployment/Service/StatefulSet/Ingress/
  NetworkPolicy/migrační Job/zálohovací CronJob + skript na Secret
- dokumentace: `docs/deployment.md`, `docs/github.md`, `docs/release-checklist.md`

## Požadavky

- **Docker Desktop** (WSL2) pro lokální běh – projekt ho sám nenainstaluje.
- Python 3.12+ a Node.js 20+ pro vývoj bez Dockeru.
- Pro nasazení: `kubectl` (1.26+, obsahuje kustomize) a přístup ke clusteru.

## 1) Lokální vývoj (Docker Compose)

```powershell
cd <kořen repozitáře>/eshop-app
copy .env.example .env          # + doplň vygenerovaná hesla (viz README níže)
docker compose up -d --build
docker compose ps               # všechny služby healthy/running
```
- katalog: http://localhost:5173 · Swagger (OpenAPI): http://localhost:8001/docs
- MySQL z hostitele: `localhost:3307` (účet `eshop_app`)
- Zastavení bez smazání dat: `docker compose stop` (nikdy `down -v`!)

Heslo vygeneruješ i bez openssl (PowerShell):
```powershell
-join ((65..90)+(97..122)+(48..57)+'!#$%&*+-=?@^_' | Get-Random -Count 32 | ForEach-Object {[char]$_})
```

## 2) Testy

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
# → 118 passed, 12 skipped (12 vyžaduje MySQL – marker `integration`,
#   env TEST_MYSQL_URL; pokrytí unit testy 92 %)
```
```powershell
cd frontend
cmd /c npm install          # jen jednou (v PowerShell použij cmd /c)
cmd /c npm run typecheck
cmd /c npm run build
```
Stejné kroky běží automaticky v CI + navíc 12 integračních testů nad MySQL 8.4
s reálnou aplikací migrací (`.github/workflows/ci.yml`) – CI je zelený
(poslední běh `main` SUCCESS, 2026-12-20).

## 3) Produkční obrazy

```powershell
docker build -f backend/Dockerfile.prod -t ghcr.io/<owner>/<repo>-backend:v0.0.1 backend
docker build -f frontend/Dockerfile.prod -t ghcr.io/<owner>/<repo>-frontend:v0.0.1 frontend
```
Publikaci na GHCR řeší workflow `release.yml` (tag `v*`) – viz `docs/github.md`.

## 4) Kubernetes – NASAZENO (verze 1.0.0, 2026-12-20)

Balíček je aplikován na školním k3s clusteru `https://eshop.kube.sspu-opava.cz/`
(node `sspu-worker-5`) a ověřen. Příkazový postup níže slouží pro opětovné
nasazení nebo aktualizaci:

```powershell
.\k8s\create-resources.ps1     # namespace + ConfigMap s dumpem + Secret (interaktivně)
# pak UPRAVIT: k8s/kustomization.yaml (obrazy+tag) a k8s/ingress.yaml (host)
kubectl diff -k k8s            # preview změn – doporučené
kubectl apply -k k8s
kubectl -n eshop wait pod/db-0 --for=condition=ready --timeout=10m
kubectl -n eshop wait job/migrate --for=condition=complete --timeout=10m
```
Kompletní postup, zálohy, obnova, varianta externí DB: **`docs/deployment.md`**.
Před každým **dalším** nasazením projdi **`docs/release-checklist.md`**.

## Bezpečnostní pravidla (držme je)

- Tajné hodnoty jen z prostředí (`DB_PASSWORD`, `JWT_SECRET_KEY`) – nikdy ne
  v kódu ani v Gitu; `.env` je gitignored, `k8s/secret.example.yaml` má jen placeholdery.
- Hesla uživatelů: Argon2id. JWT nikdy v cookie ani localStorage.
- Role rozhoduje backend (`get_current_admin`); registrace vždy `zakaznik`;
  admin vzniká výměnou CLI přístupem.
- Dotazy výhradně SQLAlchemy (parametrizovaně), validace Pydanticem.
- Zdravotní sonda prozradí jen to, že žije API + DB (`SELECT 1`), ne obsah.
- K8s: non-root kontejnery, `readOnlyRootFilesystem`, `drop ALL`,
  NetworkPolicy default-deny + povolené hrany, Secret mimo Git.

## Struktura projektu

```
eshop-app/
  .github/workflows/     # ci.yml, release.yml
  backend/
    app/                 # FastAPI: config, db, modely, schémata, routy
    alembic/             # migrace 0001–0003 (lineární řetězec na head)
    tests/               # pytest (logika + marker integration)
    Dockerfile           # DEV obraz (pro compose) – neměnit
    Dockerfile.prod      # PRODUKČNÍ obraz (K8s/GHCR)
    k8s_migrate.sh       # idempotentní migrace pro K8s Job
    healthcheck.py
  frontend/
    src/                 # React/TS: katalog, košík, objednávky, admin
    nginx/default.conf.template   # šablona pro nginx-unprivileged (envsubst)
    Dockerfile / Dockerfile.prod
  db/initdb/             # školní dump (pouze pro prázdný svazek!)
  k8s/                   # Kustomize: Deployments, Services, StatefulSet,
                         # Ingress, NetworkPolicy, Job, CronJob, skripty
  docs/                  # dokumentace (viz tabulka níže) + original/ (archiv školy)
  docker-compose.yml     # DEV stack
  .env.example           # vzor; skutečný .env nikdy neukládat do Gitu
```

## Dokumentace

| soubor | obsah |
|---|---|
| `docs/architecture.md` | vrstvy (dev + prod), datový model, API povrch, zabezpečení |
| `docs/deployment.md` | kompletní nasazení na K8s (PowerShell), zálohy, obnova, troubleshooting |
| `docs/github.md` | repozitář, branch model, CI, GHCR, release tagy, pravidla tajemství |
| `docs/release-checklist.md` | checklist před každým nasazením |
| `docs/migrations.md` | Alembic – pravidla, offline ověření, dráha K8s + CI |
| `docs/kubernetes-plan.md` | původní plán → mapa toho, co je v `k8s/` |
| `docs/implementation-plan.md` | fáze projektu + jejich stav |
| `docs/audit-summary.md` | shrnutí auditu školních podkladů |
| `docs/original/` | archiv školních podkladů – **NESAHAT** (read-only) |

## Co je ověřeno (2026-12-20 – nasazení verze 1.0.0)

1. CI na GitHubu – zelený (poslední běh `main` SUCCESS), včetně 12
   integračních testů nad MySQL 8.4 s reálnou aplikací migrací.
2. Build + push image na GHCR přes workflow „Publish Images (GHCR)“ na tagu
   `v1.0.0` (běh SUCCESS): `ghcr.io/jakubdr/eshop-parfemy-backend:1.0.0`,
   `ghcr.io/jakubdr/eshop-parfemy-frontend:1.0.0`.
3. GitHub Release „v1.0.0 – e-shop s parfemy (nasazeno + overeno)“ publikován.
4. Nasazení na školní k3s cluster `https://eshop.kube.sspu-opava.cz/`
   (node `sspu-worker-5`) + ověření chodu aplikace.
5. Denní zálohy DB běží přes CronJob uvnitř clusteru (PVC, retention 7 kopií).
6. Živá migrace Alembicem proběhla migračním Jobem (idempotentní
   `k8s_migrate.sh`: ověření dumpu → `stamp 0001_baseline` → `upgrade head`).
   Nikdy nepoužívej ruční `alembic stamp head` – přeskočil by migrace.

Co zbývá: obsahová rozšíření (Fáze 4) – viz `docs/implementation-plan.md`.
