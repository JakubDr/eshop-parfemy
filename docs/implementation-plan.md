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
- [x] ověření reálným Dockerem – provedeno v CI na GitHubu (testy + build)
      a nasazením na školním clusteru (2026-12-20)
- [x] `alembic stamp` + `upgrade` proti běžící DB – provedeno migračním
      Jobem na clusteru (2026-12-20)

## Fáze 2 – účty, košík, objednávka zapsaná do DB (HOTOVO)

- [x] tabulka `uzivatel` (1:0..1 na zakaznik) + role, Argon2id hash, přihlášení JWT
- [x] idempotency klíč proti duplicitní objednávce (vlastnictví ošetřeno – replay cizího klíče je 409)
- [x] `POST /api/orders` v transakci + `SELECT ... FOR UPDATE` na `parfem.skladem`
- [x] Pydantic validace formátu (e-mail, PSČ, telefon) – vstup od zákazníka
- [x] správa katalogu a zákazníků přes admin API – navrženo a implementováno
      ve 1.3.0 (ve vývoji, zatím nevydáno); správa fotek, značek a kategorií
      zatím ve plánu
- [x] historie objednávek zákazníka + detail; přechody stavu mění admin přes
      `/api/admin/orders/{id}/status` (pravidla hájí backend)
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

## Fáze nasazení (pracovní balíček „Phase 3“ podle zadání školy) – DOKONČENO 2026-12-20 (NASAZENO + OVĚŘENO)

- [x] konečný stav testů: 118 unit + 12 integration (lokálně skip bez MySQL –
      vyžadují env `TEST_MYSQL_URL`; v CI všech 130 PASS), pokrytí unit testy 92 %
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
- [x] push na GitHub + běh CI – zelený (poslední běh `main` SUCCESS, 2026-12-20)
- [x] publikace image na GHCR – workflow „Publish Images (GHCR)“ na tagu
      `v1.0.0` SUCCESS: `ghcr.io/jakubdr/eshop-parfemy-backend:1.0.0`,
      `ghcr.io/jakubdr/eshop-parfemy-frontend:1.0.0`
- [x] nasazení na školní K8s – k3s cluster `https://eshop.kube.sspu-opava.cz/`
      (node `sspu-worker-5`), ověřeno 2026-12-20; GitHub Release
      „v1.0.0 – e-shop s parfemy (nasazeno + overeno)“ publikován

## Fáze 4 – obsahová rozšíření (NEHOTOVO)

- [ ] `obrazek_parfemu` (URL soubory, ne BLOB) + nahrávání
- [ ] `adresa_zakaznika` (více adres, default flag), `slevovy_kupon`, `hodnoceni_parfemu`
- [ ] přesun `urceni` z kategorie na parfém (migrace + datový přesun)

## Fáze 5 – Kubernetes (škola) – DOKONČENO 2026-12-20
- manifesty + Kustomize + skripty jsou v `k8s/` (Fáze nasazení výše);
  nasazení na školní k3s cluster + ověření proběhly 2026-12-20
  (`https://eshop.kube.sspu-opava.cz/`, node `sspu-worker-5`); denní zálohy
  běží přes CronJob (PVC, retention 7 kopií) – postup viz
  `docs/deployment.md` + `docs/release-checklist.md`

## Pracovní zvyklosti
- Každá fáze = samostatné commity (větev + PR styl).
- Změna DB schématu = Alembic migrace, nikdy ruční editace dumpu.
- Testy musí být spustitelné: `pytest` (logika) + `pytest -m integration` (MySQL).
- Frontend drží TypeScript `npm run typecheck` čistý.
- CI ověřuje i živou aplikaci migrací na dočasné MySQL (nikdy proti školní DB).
- Školní hodnoty (namespace/storageClass/hostname/ingress) nikdy nehardcodovat
  do manifestů – vše jen v `k8s/kustomization.yaml` + `k8s/ingress.yaml`.
