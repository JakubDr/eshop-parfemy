# ROADMAP – plán dalšího vývoje

Plán je závazné pořadí fází. Jednotlivé fáze se **začínají jen po schválení
člověkem**; tato dokumentace nic neimplementuje.

## [1.4.0] – lokální kandidát, čeká na vydání

- Hotovo lokálně včetně nákupu hosta, sloučení, výdeje, simulace, účtu,
  změny hesla, sdílených limitů, expirace a řízené údržby. [Stav](PROJECT_STATUS.md).
- Další postup po schválení podle [plánu](RELEASE-V1.4.0.md). Nejprve CI
  a obrazy, následně samostatná provozní kontrola, migrace a aktivace expirace.
- Později rozhodnout o retenci fronty a kontaktech, obnově správce i doručování.
  Skutečná pošta a finanční transakce zůstávají mimo rozsah tohoto vydání.

## [1.0.1] – hotovo, mergnuto do `main` (#2/#3) a nasazeno
- P0: overlay tlačítek na kartách, odkaz na docs, souběžné storno (FOR UPDATE),
  maskování e-mailů v logách, 404 validní HTML, abort signal objednávek.
- P1: per-field validace registrace/přihlášení/checkoutu, české labely +
  skloňování, ribbon dema, focus-visible, pryč technické výpisy z UI.
- Sladění verzí na 1.0.1 + regresní test souběžného storna.

## [1.1.0] – vydáno a nasazeno 21. 12. 2026 (PR #6 a #7)
- Prémiový vizuální redesign katalogu i detailu (paleta VELORA, serifová
  typografie, hlavička, karty, patička). ✅
- Před vydáním doplněna kontrola dobírky a součty s dopravou v odpovědi košíku. ✅
- Jemné animace (nástupy karet, hover, přechody) respektující
  `prefers-reduced-motion`. ✅
- Vizuální systém flakonů (8 tvarů × 7 palet) + **připravenost na fotografie**
  (`import.meta.glob`, `docs/PRODUCT_IMAGES.md`) – bez změny schématu. ✅
- Navíc nad rozsah: stránky **Značky** a **O projektu** (původně plánované až
  ve 1.3.0), skip-link, demo pruh, filtry čtené z URL. ✅
- **Přesunuto do 1.2.0**: skutečné fotografie všech 20 parfémů a tabulka
  `parfem_foto` + nahrávání – vyžadují změnu schématu (Alembic) a licence fotek,
  což tato fáze výslovně zakazovala.
- Integrace s MySQL a ověření po nasazení jsou popsány v `docs/PROJECT_STATUS.md`.

## [1.2.0] – nasazeno 21. 12. 2026

- Lokální ilustrační obrázky, responzivní banner, česká typografie a úpravy rozhraní.
- Správa obrázků, změny schématu a plná administrace zůstávají pro samostatnou fázi.

## Plná administrace – částečně splněno (1.3.0)
- Hotové jsou kontakty a historie zákazníků, deaktivace a obnova, správa
  katalogu s přiřazením značky a kategorie, sklad s povinným důvodem změny,
  grafy objednávek a plateb a [CLI pro založení správce](ADMIN_ACCOUNT.md).
- Zbývá
  - [Fáze 8E](SECURITY-V1.4.0.md) doplnila změnu vlastního hesla a řízenou
    obnovu účtu zákazníka. Zbývá schválit doručování a provozní postup pro
    ztrátu přístupu správce. SMTP je vypnuté.
  - Správa **fotek** (nahrávání/ořezání) – nyní se používají lokální ilustrace a náhradní flakon.
  - Správa **značek a kategorií** (vytváření a editace číselníků).
  - Správa **skladů** (více skladů, převody, zámkování) – navazuje na ledger.
  - **Audit operací** administrace (kdo/co/kdy mimo historii objednávek).
  - **RBAC** – další role nad rámec zákazníka a správce (editace, čtenář, operátor).

## [1.3.0] – nasazeno 22. 12. 2026
- Číslo 1.3.0 náleží rozšířené administraci (detail v `CHANGELOG.md`);
  původní plán **plných analitik nad SQL views** a **ER diagramu** se
  posouvá do dalšího vydání.
- ~~Stránka **O projektu**~~ – splněno dříve ve 1.1.0 (popis pro návštěvníky + školní kontext).

## Průběžné technické dluhy (zařadit kdykoli)
- Opravit downgrade chain revizí 0002/0003 (P1 audit).
- Při dalších změnách udržet čistý výsledek `alembic check`.
- Ověření testů v produkčním image (Python 3.12) místo lokálního 3.14.
- P2 body z auditu FAZE 1 (`analyza-kvalita-f1.md`): ověření konfigurace klíče JWT
  napříč replikami a zpracování URL v protokolech proxy.
