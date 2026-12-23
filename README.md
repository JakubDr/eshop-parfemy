# E-shop s parfémy VELORA – `eshop-app`

Vývojový projekt vycházející ze školního databázového návrhu
(`docs/original/` – read-only archiv, SHA-256 ověřeno). Tři vrstvy:
**MySQL 8.4 → FastAPI → React/TS**.

> **Běžící aplikace:** <https://eshop.kube.sspu-opava.cz/> – školní demo na
> k3s clusteru; data jsou fiktivní, platební brána záměrně chybí.
>
> [Vydání](https://github.com/JakubDr/eshop-parfemy/releases) · [Stav ověření](docs/PROJECT_STATUS.md)

## VELORA 1.4.0 – nasazeno 23. 12. 2026

[Veřejné vydání](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.4.0)
zahrnuje zákaznické účty, změnu hesla, košík hosta se sloučením,
nákup bez registrace, fiktivní výdejní místa a volitelnou simulaci platby.
Administrace zahrnuje přehled, objednávky, zákazníky, produkty a sklad.
[Založení správce](docs/ADMIN_ACCOUNT.md) je samostatná provozní operace.

Pro demo používejte jen smyšlené údaje. `MAIL_MODE=disabled` vypíná poštu
i obnovu hesla včetně žádosti správce. Znáte-li současné heslo, změňte ho
v účtu. `DEMO_PAYMENTS=true` umožní u nových objednávek kartou vyzkoušet
simulaci bez zadávání údajů karty. Ve školním prostředí je zapnutá, výchozí hodnota je `false`.
[Plán aktualizace, expirace a návratu](docs/RELEASE-V1.4.0.md).

### Vizuální úpravy 1.2.0

Vizuální aktualizace používá [lokální obrázky a fonty](docs/PRODUCT_IMAGES.md)
a zachovává kompatibilitu s API 1.1.0. Produktové vizualizace jsou ilustrační
a byly vytvořeny pomocí AI. Stav kontrol je v [PROJECT_STATUS](docs/PROJECT_STATUS.md).

## Provozní omezení

- Přechod vyžaduje odstávku a upgrade 0003 → 0004 → 0005. Verze se nesmějí
  provozovat současně. Downgrade může vést ke ztrátě dat a je blokovaný.
- Přihlášení používá JWT v `sessionStorage`. Při XSS je ohrožený.
  Registrace hlásí obsazenou adresu, vlastnictví e-mailu se neověřuje.
- Doklad hosta je dostupný jen v původním prohlížeči nejvýše hodinu.
  Ve školním prostředí kontroluje plánovač nezaplacené objednávky každých pět minut.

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
- historie objednávek zákazníka, admin API pro objednávky, katalog, sklad a zákazníky,
  CLI `python -m app.cli_create_admin` pro prvního admina
- skladový ledger `skladovy_pohyb` + audit přechodů stavu objednávky
- Alembic řetězec `0001_baseline → 0002_users_cart → 0003_stock_history → 0004_checkout → 0005_security`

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

**Verze 1.1.0 – redesign VELORA (nasazeno 21. 12. 2026)**
- prémiová vizuální identita (paleta, typografie čistě lokálními pismy,
  hlavička s vyhledáváním, karty, patička, skip-link, demo pruh) – bez změny
  funkcí ani API
- vizualizace produktů: 8 tvarů flakonu × 7 palet + připravenost na fotografie
  (`import.meta.glob`, `docs/PRODUCT_IMAGES.md`) – bez změny schématu
- stránky Značky a O projektu; přístupnost (focus prstenec, touch-cíle 44 px,
  `prefers-reduced-motion`); korektura textů (např. „Dokončení nákupu“)
- V izolovaném prostředí prošlo 119 unit a 13 integračních testů. Na veřejné adrese jsme ověřili katalog, detail, filtry, mobilní menu a formuláře bez odeslání.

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
if (-not (Test-Path .env)) { Copy-Item .env.example .env }  # doplňte místní údaje
docker compose up -d --build
docker compose ps               # všechny služby healthy/running
```
- katalog: http://localhost:5173 · Swagger (OpenAPI): http://localhost:8001/docs
- MySQL z hostitele: `localhost:3307` (účet `eshop_app`)
- Zastavení bez smazání dat: `docker compose stop` (nikdy `down -v`!)

Použijte vlastní hodnoty ze správce hesel. Po prvním importu samotného
školního dumpu postupujte podle [migrací](docs/migrations.md). Samotný start
Compose nezajistí potřebnou revizi 0005. Existující DB znovu nestampujte.

## 2) Testy

V `backend/` spusťte `python -m pytest -q`. Testy s příznakem `integration`
vyžadují izolovanou QA instanci a čerstvý dump. Ve `frontend/` spusťte
`npm.cmd run build` a `node --test tests/product-images.test.mjs`.
[Postup a výsledky včetně Playwrightu](docs/TESTING-V1.4.0.md).

## 3) Produkční obrazy

Z kořene repozitáře po instalaci Dockeru. Výběr vstupů backendu omezuje
`backend/Dockerfile.prod.dockerignore`. Kontext obsahuje i šablony mimo backend.

```powershell
docker build -f backend/Dockerfile.prod -t velora-backend:1.4.0 .
docker build -f frontend/Dockerfile.prod -t velora-frontend:1.4.0 frontend
```

## 4) Kubernetes

Školní overlay používá ověřené digesty 1.4.0. Před změnami zkontrolujte
[skutečný provozní stav](docs/deployment.md) včetně aktivace a ochrany expirace.
[Checklist](docs/release-checklist.md) rozlišuje místní a provozní kontroly.

## Bezpečnostní pravidla (držme je)

- Tajné hodnoty jen z prostředí (`DB_PASSWORD`, `JWT_SECRET_KEY`) – nikdy ne
  v kódu ani v Gitu; `.env` je gitignored, `k8s/secret.example.yaml` má jen placeholdery.
- Hesla uživatelů: Argon2id. JWT nikdy v cookie ani localStorage.
- Role rozhoduje backend (`get_current_admin`); registrace vždy `zakaznik`;
  správce se zakládá přes interaktivní CLI.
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
    alembic/             # migrace 0001–0005 (lineární řetězec na head)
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
| `CHANGELOG.md` | historie vydání |
| `docs/WORK_PROGRESS.md` | pracovní deník aktuální session (Etapy A–G, stavy VERIFIED) |
| `docs/REPORT-VELORA-v1.1.0.md` | report z session v1.1.0 – co bylo uděláno a ověřeno |
| `docs/PRODUCT_IMAGES.md` | seznam očekávaných názvů fotek produktů (20 z dumpu) |
| `docs/PROJECT_CONTEXT.md` | školní zadání + nadstavba + klíčová rozhodnutí |
| `docs/PROJECT_STATUS.md` | aktuální stav s VERIFIED/NOT VERIFIED a důkazy |
| `docs/ROADMAP.md` | rozsah 1.4.0 a další rozvoj |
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

## Ověření a historie

Aktuální výsledky i záznamy předchozích vydání uvádí
[PROJECT_STATUS](docs/PROJECT_STATUS.md). V této fázi nebyla kontaktována produkce.

## Využití AI (transparentně)

Při vývoji této aplikace i její dokumentace jsem výrazně využíval AI
asistenta (kódovací agent + prohlížečové testování). AI navrhoval kód,
spouštěl testy i opravy, ale klíčová rozhodnutí, zadání a kontrola výsledků
jsou lidské: veškerý publikovaný kód jsem projel a ověřil testy. Žádné
osobní ani skutečné platební údaje se v projektu nevyskytují – vše je
syntetické pro školní demo.
