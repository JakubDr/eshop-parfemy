# Implementacni plan – e-shop s parfémy

## Fáze 1 – zakladni propojeni DB + API + frontend (TATO FÁZE)

- [x] Git repozitar `main`, `.gitignore`, archiv originalu + SHA-256
- [x] Docker Compose: MySQL 8.4 + FastAPI + Vite, pojmenovane volume, healthchecky
- [x] Inicializace DB ze skolniho dumpu (jen do prazdneho volumu)
- [x] ORM modely (SQLAlchemy 2.0) + Pydantic schema
- [x] API: `/api/health`, `/api/products`, `/api/products/{id}`, `/api/brands`, `/api/categories`
- [x] Filtry, radeni, stránkovani, JOIN na znacku/kategorii
- [x] Frontend: katalog + detail produktu, nacteni z API, stavy nacteni/chyba/prazdny vysledek
- [x] pytest (logika nad nahradou SQLite + marker `integration` pro MySQL)
- [x] dokumentace (README, architecture, kubernetes-plan)
- [ ] ověření reálnym Dockerem (na tomto stroji Docker chybi – viz report)
- [ ] `alembic stamp head` proti běžící DB (az po Dockeru)

## Fáze 2 – ucty, kosik, objednávka zapsana do DB
- tabulka `uzivatel` (1:0..1 na zakaznik) + role, Argon2 hash, prihlaseni JWT
- idempotency klic proti duplicitni objednávce
- `POST /api/orders` v transakci + `SELECT ... FOR UPDATE` na `parfem.skladem`
- sprava katalogu (admin) s Pydantic validacemi formatu (email, PSC, telefon)

## Fáze 3 – skladovy ledger + historie stavu
- `skladovy_pohyb` (ledger), `parfem.skladem` jako odvozeny soucet
- `objednavka_stav_history` (audit prechodu), straz pravidel prechodu
- trigger nebo aplikacni straz `celkova_cena` vs. polozky

## Fáze 4 – obsahove rozssireni
- `obrazek_parfemu` (URL soubory, ne BLOB) + nahravani
- `adresa_zakaznika` (vice adres, default flag), `slevovy_kupon`, `hodnoceni_parfemu`
- presun `urceni` z kategorie na parfém (migrace + datovy presun)

## Fáze 5 – Kubernetes (skola)
- manifests (Deployment/Service/ConfigMap/Secret/Ingress/NetworkPolicy),
  StatefulSet nebo spravovana MySQL, Job pro migrace, zálohy
- viz `docs/kubernetes-plan.md`

## Pracovni zvyklosti
- Kazda faze = samostatny commit (az branch + PR styl).
- Zmena DB schema = Alembic migrace, nikdy rucni editace dumpu.
- Testy musi byt spustitelne: `pytest` (logika) + `pytest -m integration` (MySQL).
- Frontend drzi TypeScript `npm run typecheck` czysty.
