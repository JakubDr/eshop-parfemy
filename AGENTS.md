# AGENTS.md – pravidla pro AI agenty i vývojáře

Tento repozitář je školní demonstrační e-shop s parfémy (viz `docs/PROJECT_CONTEXT.md`).
Kdokoli (člověk i AI agent) zde pracuje, řídí se těmito pravidly.

## Co znáte, aniž byste se museli ptát
- Cílem je **školní demo**, ne komerční produkt: data jsou fiktivní, platební brána chybí záměrně.
- Frontend: React 19 + TypeScript + Vite (`frontend/`), bez CSS frameworku – vlastní `styles.css`.
- Backend: FastAPI + SQLAlchemy 2 + PyMySQL (`backend/`), MySQL 8.4 schema `eshop_parfemy` (9 tabulek ze školního dumpu + 5 tabulek fáze 2 přes Alembic).
- UI je **kompletně česky, na vykání**, ceny/datumy přes `Intl` `cs-CZ`.
- Backend je jediná autorita: ceny, košík, storno, zásoba – nic se nepočítá na klientovi.

## Povinné postupy před jakoukoli change
1. Přečtete `docs/PROJECT_STATUS.md` (co je ověřeno) a `docs/ROADMAP.md` (co se nesmí teď).
2. Žádné refaktory/redesign nad rámec úkolu; žádné nové závislosti bez dohody.
3. `docs/original/` je **nezměnitelné** školní zadání – nikdy nesahat.
4. Produkční DB, školská infrastruktura a cizí aplikace se neshánějí – nesahat na ně.
5. Migrace jen přes Alembic revize (`docs/migrations.md`); indexy v DB nemazat.
6. Tajné hodnoty (hesla, tokeny, JWT secret) nikdy neukládat do kódu, logů ani repozitáře.

## Kvalita kódu
- Conventional Commits (`fix(scope): …`, `feat(scope): …`, `docs: …`, `chore: …`), česky.
- Frontend: `npm.cmd run build` (tsc + vite) musí projít; nové třídy používat jen přes `styles.css`.
- Backend: `pytest -q` (SQLite unit) + `pytest -m integration` s `TEST_MYSQL_URL` (izolovaná MySQL) musí projít.
- UI texty: skloňovat počty (`frontend/src/cz.ts` – `cetnost`), enuma překládat (`URCENI_LABEL`), chyby uživatele česky a per-field.
- Ověření UI dělat přes Playwright MCP (mobil 390×844 + desktop); console errors musí být nulové krom záměrných negativních testů.

## Git
- Pracovat na větvích (`fix/…`, `feat/…`), **NEpush / NEmerge / nrelease / ndeployovat** bez výslovného schválení člověkem.
- Commitovat po smysluplných celcích, ne jedna změna = commit.
