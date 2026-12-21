# WORK_PROGRESS – průběžný stav práce (FÁZE 4, příprava v1.1.0)

Tento soubor je pracovní deník autonomní session. Průběžně se aktualizuje.
Rozlišujeme stavy: **VERIFIED** / **IMPLEMENTED** / **FAILED** / **BLOCKED** / **NOT VERIFIED**.

## Zahájení session
- Systémový čas na začátku: **2026-12-21 06:42** (středoevropský čas stroje).
- Repozitář: `JakubDr/eshop-parfemy` (správně).
- Pracovní větev: `feature/velora-v1.1.0` (vytvořena z `main` @ `1904e51`, čistý strom).
- Produkční verze: **v1.0.1** (nasazena). Lokální vývojová větev míří na **v1.1.0** (zatím nenasazeno).
- Prostředí: `node_modules` + `backend/.venv` přítomny. **Docker chybí, MySQL (13306/3306) neběží** → lokální backend proti reálné DB nelze spustit. Testování proběhne přes `vite preview` + Playwright s mockovaným API (syntetická data). Produkce se nepoužívá.

## Rozsah (prioritizovaný)
1. Etapa A – profesionální redesign VELORA (nejvyšší priorita)
2. Etapa B – podpora produktových obrázků (SVG ilustrace + připravenost na fotografie)
3. Etapa C – kompletní česká korektura
4. Etapa D – uživatelský komfort (stavy, přístupnost, prefers-reduced-motion)
5. Etapa F – automatizované ověření + screenshoty
6. Etapa G – dokumentace + OpenCode Skills
7. Etapa E – stránka O projektu (do hlavičky patří odkaz, proto vznikne)

## Stav etap
| Etapa | Stav | Poznámka |
|---|---|---|
| A – redesign | NOT VERIFIED | dosud nezačato |
| B – obrázky | NOT VERIFIED | dosud nezačato |
| C – korektura | NOT VERIFIED | dosud nezačato |
| D – komfort | NOT VERIFIED | dosud nezačato |
| E – O projektu | NOT VERIFIED | dosud nezačato |
| F – testy | NOT VERIFIED | dosud nezačato |
| G – dokumentace | NOT VERIFIED | dosud nezačato |

## Poslední ověřený stav
- `main` @ `1904e51` (v1.0.1) – předchozí session, ověřeno buildem + E2E (viz `docs/PROJECT_STATUS.md`).
- Zde: zatím žádné změny kódu.

## Záznam změn (chronologicky)
- 06:42 – převzaty dokumenty (AGENTS, README, HANDOVER, PROJECT_STATUS, ROADMAP, CHANGELOG, PROJECT_CONTEXT); ověřen git stav; vytvořena větev `feature/velora-v1.1.0`.
