# E-shop s parfémy VELORA – `eshop-app`

Vývojový projekt vycházející ze školního databázového návrhu
(`docs/original/` – read-only archiv, SHA-256 ověřeno). Tři vrstvy:
**MySQL 8.4 → FastAPI → React/TS**.

> **Běžící aplikace:** <https://eshop.kube.sspu-opava.cz/> – školní demo na
> k3s clusteru; data jsou fiktivní, platební brána záměrně chybí.
>
> **Stav (2026-12-21):** **v1.0.0 i v1.0.1 jsou nasazeny a ověřeny** (CI zelený,
> obrazy na GHCR, GitHub Release, denní zálohy CronJobem; `main` @ `1904e51`).
> Opravná vlna 1.0.1 byla mergnuta přes Pull Request (#2/#3).
> Nová verze **v1.1.0 (redesign VELORA) je hotová na lokální větvi
> `feature/velora-v1.1.0` a čeká na review, merge a nasazení** – nic se
> netlačí bez souhlasu člověka (viz `AGENTS.md`).

## Známá omezení (přiznaná, ne skrytá)

- **Alembic:** downgrade chain revizí `0002`/`0003` nejde sestavit pozpátku
  (upgrade cesty jsou ověřeny živě); `alembic check` hlásí drobný drift
  názvů/indexů – viz `docs/PROJECT_STATUS.md`.
- **Provoz:** v1.0.1 nasazena na cluster a ověřena; nasazení **v1.1.0**
  zatím proběhnout nemohlo – čeká na schválený merge + release.
- **Validace 422:** u neznámých validačních chyb může pydantic echoed
  `input` v `detail` odpovědi (interní konvence FastAPI); frontend
  syrový detail nikdy nezobrazuje uživateli, jen mapuje chyby po polích.
- **Designová rozhodnutí:** přihlášení záměrně neprozrazuje, zda e-mail
  existuje (ochrana proti vyčerpávání účtů); registrace naopak hlásí
  duplicitní e-mail kódem 409 (běžná e-shopová praxe). Token je v
  `sessionStorage` (XSS expozice) – vědomé rozhodnutí školního dema.
- **Chybí:** reset hesla e-mailem (SMTP školy), produktové fotografie,
  platební brána – vše je fiktivní demo. Podrobnosti: `analyza-kvalita-f1.md`,
  `docs/ROADMAP.md`.

## Použité technologie

| vrstva | technologie |
|---|---|
| databáze | MySQL 8.4 (InnoDB, utf8mb4_0900_ai_ci), Alembic migrace |
| backend | Python 3.12, FastAPI, SQLAlchemy 2.0, Pydantic v2, PyMySQL, Argon2id, JWT HS256 |
| frontend | React 19, TypeScript, Vite 7, vlastní CSS (žádný framework) |
| provoz | Docker, Kubernetes (Kustomize), GitHub Actions, GHCR |
| testy | pytest + TestClient (SQLite), pytest nad MySQL (integration), Playwright (E2E) |

## Architektura

```mermaid
flowchart LR
    U[zákazník / administrátor] -->|HTTPS| NGINX[nginx-unprivileged\nSPA + reverzní proxy]
    NGINX -->|/| FE[React SPA\nstatické assety]
    NGINX -->|/api, /docs| BE[FastAPI\nrouty: katalog, košík,\nobjednávky, admin]
    BE --> ORM[SQLAlchemy 2 + Pydantic]
    ORM --> DB[(MySQL 8.4 StatefulSet\neshop_parfemy + Alembic)]
    subgraph klíčová rozhodnutí
        L1[server-side košík\na autorita cen]
        L2[FOR UPDATE zámek\npři změně stavu]
        L3[idempotency klíč\nproti duplicitě]
        L4[skladový ledger\n+ audit přechodů]
    end
    BE --- L1 --- L2 --- L3 --- L4
```

Vývoj bez Dockeru: Vite dev proxy (`/api`, `/docs`) → uvicorn → MySQL.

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
  katalogu a zákazníků je v plánu),
  CLI `python -m app.cli_create_admin` pro prvního admina
- skladový ledger `skladovy_pohyb` + audit přechodů stavu objednávky
- Alembic řetězec `0001_baseline → 0002_users_cart → 0003_stock_history`

**Verze 1.0.1 – opravná vlna (mergnuto přes PR #2/#3, nasazeno)**
- P0: klikatelná tlačítka na kartách (overlay fix), funkční odkaz na API docs
  (Vite dev proxy i nginx produkčně proxyují `/docs` + `/openapi.json`), zámek
  `FOR UPDATE` proti dvojitému vrácení zásob při souběžném stornu, maskování
  e-mailů v logách, 404 bez neplatného HTML, správný abort signal
- P1: validace registrace/přihlášení/checkoutu po jednotlivých polích
  (české hlášky, fokus, zachování hodnot, show/hide hesla), české labely +
  skloňování počtů, ribbon „školní demo“, `:focus-visible`, pryč technické
  výpisy z UI
- nový regresní test souběžného storna nad MySQL 8.4.2; sladění verzí na 1.0.1

**Verze 1.1.0 – redesign VELORA (větev `feature/velora-v1.1.0`, připraveno, nenasazeno)**
- prémiová vizuální identita (paleta, typografie čistě lokálními pismy,
  hlavička s vyhledáváním, karty, patička, skip-link, demo pruh) – bez změny
  funkcí ani API
- vizualizace produktů: 8 tvarů flakonu × 7 palet + připravenost na fotografie
  (`import.meta.glob`, `docs/PRODUCT_IMAGES.md`) – bez změny schématu
- stránky Značky a O projektu; přístupnost (focus prstenec, touch-cíle 44 px,
  `prefers-reduced-motion`); korektura textů (např. „Dokončení nákupu“)
- ověřeno: build 0 chyb, `pytest -q` 118/13, Playwright + mock API na 5
  rozlišeních (30 screenshotů v `artifacts/`, nekommitují se); nasazení čeká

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
# → 118 passed, 13 skipped (12 + 1 vyžadují MySQL – marker `integration`,
#   env TEST_MYSQL_URL; pokrytí unit testy 92 %)
.\.venv\Scripts\python.exe -m pytest -m integration   # nad MySQL 8.4
# → 13 passed: audit schématu + nový regresní test souběžného storna
```
```powershell
cd frontend
cmd /c npm install          # jen jednou (v PowerShell použij cmd /c)
cmd /c npm run typecheck
cmd /c npm run build
```
Stejné kroky běží automaticky v CI + navíc 13 integračních testů nad MySQL 8.4
s reálnou aplikací migrací (`.github/workflows/ci.yml`) – CI je zelený
(poslední běh `main` SUCCESS, 2026-12-20). UI scénáře (registrace chyby →
úspěch, nákupní koloběh, admin storno, mobil 390×844) jsou ověřeny Playwright
prohlížečem – viz `docs/PROJECT_STATUS.md`.

## 3) Produkční obrazy

```powershell
docker build -f backend/Dockerfile.prod -t ghcr.io/<owner>/<repo>-backend:v1.1.0 backend
docker build -f frontend/Dockerfile.prod -t ghcr.io/<owner>/<repo>-frontend:v1.1.0 frontend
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
| `AGENTS.md` | pravidla práce pro agenty i vývojáře (včetně git brzd) |
| `CHANGELOG.md` | historie verzí (1.0.0 + 1.0.1 nasazeno, 1.1.0 připravena na větvi) |
| `docs/WORK_PROGRESS.md` | pracovní deník aktuální session (Etapy A–G, stavy VERIFIED) |
| `docs/REPORT-VELORA-v1.1.0.md` | report z session v1.1.0 – co bylo uděláno a ověřeno |
| `docs/PRODUCT_IMAGES.md` | seznam očekávaných názvů fotek produktů (20 z dumpu) |
| `docs/PROJECT_CONTEXT.md` | školní zadání + nadstavba + klíčová rozhodnutí |
| `docs/PROJECT_STATUS.md` | aktuální stav s VERIFIED/NOT VERIFIED a důkazy |
| `docs/ROADMAP.md` | plán: 1.1.0 redesign (hotový), 1.2.0 administrace + fotky, 1.3.0 analytics |
| `docs/HANDOVER.md` | předání projektu bez předchozí konverzace + pasti |
| `analyza-kvalita-f1.md` | audit kvality FAZE 1 (P0–P2 nálezy) |
| `docs/architecture.md` | vrstvy (dev + prod), datový model, API povrch, zabezpečení |
| `docs/deployment.md` | kompletní nasazení na K8s (PowerShell), zálohy, obnova, troubleshooting |
| `docs/github.md` | repozitář, branch model, CI, GHCR, release tagy, pravidla tajemství |
| `docs/release-checklist.md` | checklist před každým nasazením |
| `docs/migrations.md` | Alembic – pravidla, offline ověření, dráha K8s + CI |
| `docs/kubernetes-plan.md` | původní plán → mapa toho, co je v `k8s/` |
| `docs/implementation-plan.md` | fáze projektu + jejich stav |
| `docs/audit-summary.md` | shrnutí auditu školních podkladů |
| `docs/original/` | archiv školních podkladů – **NESAHAT** (read-only) |

## Co je ověřeno (průběžně aktualizováno, 2026-12-21)

**Produkce v1.0.0 (nasazeno, běží):**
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

**Verze 1.0.1 (mergnuto #2/#3, nasazeno na cluster):**
7. unit 118/118 + integrace 13/13 na MySQL 8.4.2 (včetně regresního testu
   souběžného storna), frontend build bez chyb;
8. Playwright E2E: registrace per-field chyby → úspěch, show/hide hesla,
   nákupní koloběh + storno jako admin, mobil 390×844, console errors 0
   (důkazy v `docs/PROJECT_STATUS.md`).
9. Nasazení na cluster + ověření produkce proběhlo po schváleném merge.

**Verze 1.1.0 (větev `feature/velora-v1.1.0`, připraveno – nasazení čeká):**
10. `npm run build` (tsc + vite) 0 chyb; `pytest -q` 118 passed / 13 skipped –
    backend logika nedotčena (jen metadata verze a titulek API);
11. Playwright + mock API: 5 rozlišení bez přetečení, hero + chipy + stránkování,
    překryv tlačítka „Do košíku“ drží, kontrast 11–19:1, `:focus-visible`,
    skip-link, `prefers-reduced-motion`, touch-cíle 44 px, nákupní koloběh,
    administrace, 404 – 0 chyb konzole; 30 screenshotů v `artifacts/`
    (nekommitují se);
12. foto-pipeline prověřen dočasným souborem (`import.meta.glob` → `<img>`,
    záloha SVG u zbývajících produktů); skutečné fotky dosud žádné.

Co zbývá: nasadit 1.1.0 (po schválení člověkem), doplnit fotografie a
obsahová rozšíření – viz `docs/ROADMAP.md` (1.2.0 administrace + fotky,
1.3.0 dashboard/analytics).

## Využití AI (transparentně)

Při vývoji této aplikace i její dokumentace jsem výrazně využíval AI
asistenta (kódovací agent + prohlížečové testování). AI navrhoval kód,
spouštěl testy i opravy, ale klíčová rozhodnutí, zadání a kontrola výsledků
jsou lidské: veškerý publikovaný kód jsem projel a ověřil testy. Žádné
osobní ani skutečné platební údaje se v projektu nevyskytují – vše je
syntetické pro školní demo.
