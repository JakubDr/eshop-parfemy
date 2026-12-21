# PROJECT_CONTEXT – kontext a rozhodnutí projektu

## Zadání (co je školní)
- Školní projekt: e-shop s parfémy na MySQL schématu `eshop_parfemy` (9 tabulek, 20 parfémů, 8 značek, 6 kategorií, 10 zákazníků, 12 objednávek – viz `db/initdb/01-eshop_parfemy.sql`).
- Původní zadání a jeho dokumentace jsou nezměnitelné v `docs/original/` (nikdy nesahat).
- Prezentace na školním clusteru (k3s + Rancher), doména `eshop.kube.sspu-opava.cz`.

## Nadstavba nad školní základ (co jsme přidali my)
- **Fáze 1** – katalog: filtrování (hledání, značka, kategorie, cena), řazení, stránkování, health check s reálným ověřením DB.
- **Fáze 2** – nákupní koloběh: registrace/přihlášení (Argon2id hash, JWT HS256, role z DB), server-side košík, objednávky s idempotency klíčem (proti dvojímu odeslání), administrace pouze objednávek (PATCH stav + audit historie + skladový ledger), Alembic migrace 0001–0003.
- **Provoz**: Docker Compose (dev), Kubernetes manifesty (base + školní overlay), CI GitHub Actions (lint + unit + integrace na dočasné MySQL 8.4 + build obrazů do GHCR + deploy), backup CronJob + restore postup.
- **Verze 1.0.1** (mergnuto #2/#3, nasazeno): P0/P1 opravy kvality – viz CHANGELOG.
- **Verze 1.1.0** (větev `feature/velora-v1.1.0`, připraveno): redesign VELORA – paleta/typografie čistě lokálními pismy, hlavička s vyhledáváním, karty, patička, skip-link; vizualizace flakonů (8 tvarů × 7 palet) + připravenost na fotografie přes `import.meta.glob`; stránky Značky a O projektu; přístupnost (focus, touch 44 px, reduced-motion). Bez zásahu do API, schématu i obchodní logiky. Detail: `docs/REPORT-VELORA-v1.1.0.md`.

## Klíčová architektonická rozhodnutí
- **Relativní cesty `/api/...`** – Vite dev proxy i nginx produkce řeší jen prefix; žádný CORS split-brain.
- **Backend autorita** – košík, ceny, zásoba i storno počítá výhradně server; klient je tenký.
- **Ledger `skladovy_pohyb`** – zásoba `parfem.skladem` je aktuální stav, ale každá změna má záznam (prodej/příjem/vrácení/korekce); dohledatelnost.
- **Zámek řádku `FOR UPDATE`** – souběžné změny téže objednávky se seřadí; SQLite zámek ignoruje, proto je race krytý až MySQL integračním testem.
- **Idempotency klíč checkoutu** – klient generuje UUID jednou na mount; opakované odeslání vrátí tutéž objednávku. Klíč se uživateli nikdy neukazuje.
- **Role z DB ne z tokenu** – token obsahuje jen identitu; role se čte z účtu (deaktivace úctu okamžitě platí).
- **Obecná hláška u přihlášení** – záměrně prozrazuje minimum (ochrana proti zjišťování existujících účtů); registrace naopak 409 hlásí duplicitu e-mailu (standardní e-shopová praxe).
- **Klientská validace jen jako early-warning** – pravidla zrcadlí `app/schemas.py`, ale rozhoduje vždy backend (422 se mapuje per-field).
- **Verze** – `backend/app/main.py` + `frontend/package.json` + `k8s newTag` drží spolu. Na `main` je **1.0.1** (tag `1.0.1` nasazen); na vývojové větvi `feature/velora-v1.1.0` je **1.1.0** – tag pro nasazení se mění až při release.

## Co záměrně chybí (school demo, ne chyba)
- Žádná platební brána – objednávka vzniká „čeká na zaplacení“ a admin ji označí ručně.
- Žádné reset hesla e-mailem (chybí SMTP školy) – naplánováno ve v1.2.0.
- Žádné produktové fotografie – ilustrační SVG zástupce; fotografie naplánovány ve v1.1.0.
