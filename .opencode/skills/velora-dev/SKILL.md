---
name: VELORA – vývoj e-shopu
description: Pravidla a příkazy pro práci v repozitáři eshop-parfemy (VELORA) – build, testy, PowerShell nástrahy, commity, zákaz push/deploy
---

# VELORA – vývoj e-shopu

Pracuješ v školním demu e-shopu s parfémy (React 19 + Vite, FastAPI + SQLAlchemy 2 +
MySQL 8.4, schema `eshop_parfemy`). Přečti `AGENTS.md`, `docs/WORK_PROGRESS.md`
(průběžný deník) a `docs/PROJECT_STATUS.md` (co je ověřeno).

## Nejdřív si ověř kontext
1. `git status` + `git branch --show-current` – pracuj na větvi `feature/…` nebo `fix/…`, nikdy přímo na `main`.
2. Přečti `docs/WORK_PROGRESS.md` (co už bylo) a `docs/ROADMAP.md` (co se nesmí teď).
3. `docs/original/` je nezměnitelné školní zadání – nikdy nesahat.

## Povelené a zakázané operace
- **Zakázáno bez výslovného schválení člověkem**: `git push`, merge, tag, release, nasazení, jakýkoli zásah do produkce, `kubectl`, školská infrastruktura, cizí aplikace.
- **Zakázáno vždy**: změny DB schématu/migrací v rámci frontendové fáze (migrace jen přes Alembic revize dle `docs/migrations.md`), mazání indexů, tajné hodnoty v kódu/logách/commitech.
- Server je jediná autorita: ceny, košík, storno, zásoba se nikdy nepočítají na klientovi.

## Příkazy (Windows PowerShell 5.1)
- `&&` nefunguje – odděluj `;`. `npm` volat vždy jako `npm.cmd`.
- Frontend build: `cd frontend` → `cmd /c "npm run build"` (tsc --noEmit + vite; musí projít 0 chyb).
- Frontend dev: `cmd /c "npm run dev"` (port 5173, proxy `/api`, `/docs`, `/openapi.json`).
- Náhled buildu: `cmd /c "npm run preview"` (port 4173, slouží `dist/`).
- Backend unit: `cd backend` → `.venv\Scripts\python.exe -m pytest -q` (očekávej 118 passed, 13 skipped; SQLite).
- Backend integrace: `pytest -m integration` vyžaduje `TEST_MYSQL_URL` (izolovaná MySQL, např. port 13306); bez ní se 13 testů skipuje.
- PowerShellstderr z `npm`/`git` vypadá jako chyba (`NativeCommandError`) – rozhoduj podle textu výstupu, ne podle exit kódu.

## Styl kódu a UI textů
- Všechny UI texty česky, na vykání; ceny/datumy přes `Intl` `cs-CZ`.
- Skloňovat počty pomocníkem `frontend/src/cz.ts` (`cetnost`), enuma překládat (`URCENI_LABEL`), chyby uživatele per-field a česky.
- Žádné nové CSS třídy mimo `frontend/src/styles.css`; žádný CSS framework; žádná nová závislost bez dohody.
- Paleta VELORA: pozadí #0D0D0F/#17171A, scény #F1EBE3, zlato #C9a66B/#E6CB98, text #F5F1EA/#B7B0A6; serifové nadpisy.

## Commity
- Conventional Commits česky (`feat(scope): …`, `fix(scope): …`, `docs: …`, `chore: …`), po smysluplných celcích – ne jedna změna = commit.
- Před commitem: `git status` (nesmí být staged `artifacts/`, `dist/`, `node_modules/`, `.env`), `git diff --check` (žádné whitespace errors).
- `artifacts/` je output ověřování (screenshoty) – zůstává v `.gitignore`, nikam se nedává.

## Pokud je něco nejasné
Raději si ověř v kódu nebo se zeptej člověka. Nikdy neuhoduj hesla, tokeny,
připojovací stringy ani contents `~/.kube/config`.
