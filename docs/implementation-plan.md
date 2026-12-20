# Implementační plán – e-shop s parfémy

## Fáze 1 – základní propojení DB + API + frontend (HOTOVO)

- [x] Git repozitář `main`, `.gitignore`, archiv originálů + SHA-256
- [x] Docker Compose: MySQL 8.4 + FastAPI + Vite, pojmenované volumy, healthchecky
- [x] Inicializace DB ze školního dumpu (jen do prázdného volumu)
- [x] ORM modely (SQLAlchemy 2.0) + Pydantic schémata
- [x] API: `/api/health`, `/api/products`, `/api/products/{id}`, `/api/brands`, `/api/categories`
- [x] Filtry, řazení, stránkování, JOIN na značku/kategorii
- [x] Frontend: katalog + detail produktu, načtení z API, stavy načtení/chyba/prázdný výsledek
- [x] pytest (logika nad náhradou SQLite + marker `integration` pro MySQL)
- [x] dokumentace (README, architecture, kubernetes-plan)
- [ ] ověření reálným Dockerem (na tomto stroji Docker chybí – viz report)
- [ ] `alembic stamp` + `upgrade` proti běžící DB (až po Dockeru / K8s)

## Fáze 2 – účty, košík, objednávka zapsaná do DB (HOTOVO)

- [x] tabulka `uzivatel` (1:0..1 na zakaznik) + role, Argon2id hash, přihlášení JWT
- [x] idempotency klíč proti duplicitní objednávce (vlastnictví ošetřeno – replay cizího klíče je 409)
- [x] `POST /api/orders` v transakci + `SELECT ... FOR UPDATE` na `parfem.skladem`
- [x] správa katalogu (admin) s Pydantic validacemi formátu (e-mail, PSČ, telefon)
- [x] historie objednávek zákazníka + detail + přechody stavu (pravidla na backendu)
- [x] `/api/shipping` – checkout si ceny dopravy bere z DB (ne hardcode)
- [x] admin CLI `python -m app.cli_create_admin` (registrace vždy jen zakaznik)
- [x] frontend: přihlášení/registrace, košík, checkout, historie objednávek, admin rozhraní
- [x] migrace `0002_users_cart` + `0003_stock_history` (offline DDL ověřen;
      živá aplikace je zajištěna CI + K8s Jobem – viz `docs/migrations.md`)

## Fáze 3 – skladový ledger + historie stavů (HOTOVO)

- [x] `skladovy_pohyb` (ledger), `parfem.skladem` jako odvozený součet
- [x] `historie_objednavky` (audit přechodů), stráž pravidel přechodů na backendu
- [x] hlídání `celkova_cena` vs. položky – aplikacní stráž (výpočet backendem
      při checkoutu; trigger dump nic takového neobsahuje)

## Fáze nasazení (pracovní balíček „Phase 3“ podle zadání školy) – READY FOR DEPLOYMENT

- [x] konečný stav testů: 108 unit + 12 integration (skip bez MySQL), tsc/build čisté
- [x] bezpečnostní review (vlastnictví zdrojů, idempotency scoped, ceny počítané
      z DB, JWT/sessionStorage, CORS, DSN bez hesla v logu) + oprava 2 nalezených bugů
- [x] produkční Docker: `backend/Dockerfile.prod` (non-root, HEALTHCHECK),
      `frontend/Dockerfile.prod` (vite build → nginx-unprivileged, SPA fallback)
- [x] `.github/workflows/ci.yml` (unit + MySQL integrace + živá migrace +
      frontend + docker build) a `release.yml` (GHCR při tagu `v*`)
- [x] Kubernetes manifesty `k8s/` (Kustomize): Deployments/Services, MySQL
      StatefulSet+PVC, ConfigMap/Secret (bez reálných hodnot), Ingress,
      NetworkPolicy, migrační Job (idempotentní `k8s_migrate.sh`),
      zálohovací CronJob, varianta externí DB
- [x] dokumentace: README, architecture, deployment, github, release-checklist,
      migrations, kubernetes-plan, implementation-plan (aktualizace)
- [ ] push na GitHub + první běh CI (čeká na souhlas – zatím nic nepushnuto)
- [ ] publikace image na GHCR (až po souhlasu + zeleném CI)
- [ ] nasazení na školní K8s (čeká na přístup + souhlas; postup `docs/deployment.md`)

## Fáze 4 – obsahová rozšíření (NEHOTOVO)

- [ ] `obrazek_parfemu` (URL soubory, ne BLOB) + nahrávání
- [ ] `adresa_zakaznika` (více adres, default flag), `slevovy_kupon`, `hodnoceni_parfemu`
- [ ] přesun `urceni` z kategorie na parfém (migrace + datový přesun)

## Fáze 5 – Kubernetes (škola) – realizace započata
- manifesty + Kustomize + skripty jsou v `k8s/` (Fáze nasazení výše);
  nasazení samotné + ověření prohlížečem proběhnou až po přístupu ke clusteru
  a souhlasu – viz `docs/deployment.md` + `docs/release-checklist.md`

## Pracovní zvyklosti
- Každá fáze = samostatné commity (větev + PR styl).
- Změna DB schématu = Alembic migrace, nikdy ruční editace dumpu.
- Testy musí být spustitelné: `pytest` (logika) + `pytest -m integration` (MySQL).
- Frontend drží TypeScript `npm run typecheck` čistý.
- CI ověřuje i živou aplikaci migrací na dočasné MySQL (nikdy proti školní DB).
- Školní hodnoty (namespace/storageClass/hostname/ingress) nikdy nehardcodovat
  do manifestů – vše jen v `k8s/kustomization.yaml` + `k8s/ingress.yaml`.
