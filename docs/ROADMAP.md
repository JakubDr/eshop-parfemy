# ROADMAP – plán dalšího vývoje

Plán je závazné pořadí fází. Jednotlivé fáze se **začínají jen po schválení
člověkem**; tato dokumentace nic neimplimentuje.

## [1.0.1] – hotovo na větvi `fix/v1.0.1` (čeká na merge/push/release)
- P0: overlay tlačítek na kartách, odkaz na docs, souběžné storno (FOR UPDATE),
  maskování e-mailů v logách, 404 validní HTML, abort signal objednávek.
- P1: per-field validace registrace/přihlášení/checkoutu, české labely +
  skloňování, ribbon dema, focus-visible, pryč technické výpisy z UI.
- Sladění verzí na 1.0.1 + regresní test souběžného storna.

## [1.1.0] – prémiový redesign + fotografie + animace
- Prémiový vizuální redesign katalogu i detailu (typografie, mezery, hloubka),
  bez změny funkcí ani API.
- Doplnit **fotografie všech 20 parfémů** (nová tabulka `parfem_foto` přes
  Alembic revizi + nahrávání souborů; licence fotek vyřešit předem).
- Jemné animace (nástupy karet, hover, přechody stránek) respektující
  `prefers-reduced-motion`.

## [1.2.0] – plná administrace
- **Trvalý administrátorský účet** (CLI bootstrap + rotace hesla), žádné
  sdílené účty.
- Správa **zákazníků** (výpis, detail, deaktivace/aktivace).
- **Reset hesla e-mailem** (vyžaduje SMTP školy – dohodnout předem).
- Správa **produktů a fotek** (CRUD produktů, nahrání/ořezání obrázků).
- Správa **značek a kategorií** (CRUD + přiřazování parfémů).
- Správa **skladů** (více skladů, převody, zámkování) – navazuje na ledger.
- **Audit operací** administrace (kdo/co/kdy mimo historii objednávek).
- **RBAC** – role além „zakazník/admin“ (editace, čtenář, operátor).

## [1.3.0] – dashboard/analytics + dokumentace projektu
- **Dashboard/analytics** postavený na **SQL views** (tržby dny/týdny,
  oblíbené značky, obrat zásob) + stránka správy.
- Stránka **O projektu** (popis pro návštěvníky + školní kontext).
- **ER diagram** schématu (aktualizovaný po každé revizi).

## Průběžné technické dluhy (zařadit kdykoli)
- Opravit downgrade chain revizí 0002/0003 (P1 audit).
- Vyřešit drift `alembic check` (název/indexy constraintů).
- Ověření testů v produkčním image (Python 3.12) místo lokálního 3.14.
- P2 body z auditu FAZE 1 (`analyza-kvalita-f1.md`): handler chyb 422 bez
  echo vstupu, nastavitelný JWT secret pro více replik, apod.
