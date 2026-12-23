# Správa schématu přes Alembic – návod po zpřístupnění Dockeru

## Vývojová větev 1.4.0

Head vývojové větve je `0005_security`. Po [0004_checkout](CHECKOUT-V1.4.0.md#migrace-návrat-a-obnova)
přidává dvě nové tabulky `limit_pozadavku` a `email_udalost` včetně indexů.
Nemění dřívější tabulky. [Zkouška upgradu a kompatibility](SECURITY-V1.4.0.md#migrace)
platí pouze pro izolovanou místní MySQL. Downgrade 0004 i 0005 je zablokovaný
kvůli zachování objednávek a auditu. Při návratu aplikace ponechte rozšířené schéma
a zastavte zpracování zpráv i obnovu přístupu.

## Historický postup do 1.3.0

Stav dosud: migrace jsou **napsané, strojem ověřené a živě vyzkoušené na
izolované MySQL 8.4.2** (chain `stamp 0001_baseline` → `upgrade head` →
`downgrade` → novamente `upgrade head` proběhl bez chyby na čerstvé
kopii školního dumpu; viz `docs/PROJECT_STATUS.md`). Jsou **zabudované do
automatických cest** – CI je aplikuje živě na dočasné MySQL 8.4
(`.github/workflows/ci.yml`: dump → integrační testy → `stamp 0001_baseline`
→ `upgrade head` → kontrola vzniklých tabulek) a Kubernetes migrační Job je
aplikuje idempotentně (`k8s/jobs/migrate-job.yaml` +
`backend/k8s_migrate.sh`, který **nejdřív ověří tabulky dumpu**). Živě běží
na produkční DB nasazené na student-cluster (Job proběhl při nasazení
v1.0.0). **Na školské ani vývojové DB nic provedeno nebylo** – platí proto
všechna níže uvedená pravidla.

## Situace po `docker compose up -d --build`

1. MySQL kontejner se při **prvním** startu sám nastartuje ze dumpu
   `db/initdb/01-eshop_parfemy.sql` (devět tabulek + data). Ten je
   inicializován **jen do prázdného volumu** `eshop_mysql_data` – při dalším
   startu už se nespouští.
2. Dump sám o sobě ale Alembic nezná – tabulka `alembic_version` neexistuje.

## Přesný postup označení baseline + aplikace rozšíření

```powershell
cd <kořen repozitáře>/eshop-app
docker compose up -d --build
docker compose ps                          # db je healthy

# uvnitř backend kontejneru (má nainstalované alembic + nastavené env z .env):
docker compose exec backend alembic stamp 0001_baseline
docker compose exec backend alembic upgrade head
docker compose exec backend alembic current   # očekáváme: 0003_stock_history (head)
```

Co to dělá:
- `stamp 0001_baseline` – zapíše do `alembic_version` řádek `0001_baseline`
  bez jakéhokoli DDL. Říká tím: „to, co je v databázi teď (devět tabulek
  z dumpu), je baseline – nic z toho nevytvářej, jen to považuj za hotové“.
- `upgrade head` – aplikuje `0002_users_cart` (účty, košík, sloupce
  `objednavka.cena_dopravy` + `idempotency_klic` + backfill ceny dopravy)
  a `0003_stock_history` (ledger + historie).

## Pravidla, která při tom dodržujeme

- `stamp` **nikdy** neprováděj proti databázi, jejíž obsah neznáš – jinak
  by migrace přeskočila tabulky, které ve skutečnosti chybí.
- Dump se používá **jen** k inicializaci prázdného volumu. Jakékoli další
  změny schématu výhradně novou Alembic revizí (`--autogenerate` proti běžící
  MySQL + ruční kontrola vygenerovaného souboru).
- `docker compose down -v` by smazál data – u tohoto projektu se nepoužívá.
- Migrace se v produkčním/nasazovacím procesu spouštějí jako samostatný
  krok (viz `docs/kubernetes-plan.md` – migration Job), ne automaticky ve
  webu.

## Poznámka k backfillu `cena_dopravy`

Revize 0002 doplňuje u **starých** objednávek z dumpu cenu dopravy podle
**aktuálního** ceníku `zpusob_dopravy` – skutečnou historickou cenu tehdejšího
dně nelze z dumpu zjistit. Nové objednávky si cenu zmrazují samy ve chvíli
vytvoření, takže se jich to už netýká.

## Offline ověření (bez databáze) – vždy po úpravě migrací

```powershell
cd backend
.\.venv\Scripts\python.exe -m alembic history            # řetězec 0001 -> 0002 -> 0003
.\.venv\Scripts\python.exe -m alembic upgrade head --sql # vyrenderuje MySQL DDL na stdout
```

`--sql` nic nespouští – jen kompiluje DDL pro MySQL dialekt. Chyba v tomto
kroku znamená chybnou migraci dřív, než se vůbec sahá na databázi.

## Živá aplikace migrací – dvě automatické cesty (bez rizika pro školskou DB)

1. **CI** – `.github/workflows/ci.yml`, job `backend-integration`:
   dočasná MySQL služba → nahraje školní dump → spustí integrační testy
   na čistém dumpu → `alembic stamp 0001_baseline` + `upgrade head` → ověří
   vznik tabulek fáze 2. DB je po jobu zahozena. Ověřeno živě na MySQL 8.4
   při každém push na GitHub (CI běží od nasazení v1.0.0).
2. **Kubernetes** – `k8s/jobs/migrate-job.yaml` spouští
   `backend/k8s_migrate.sh` (zapečen v produkčním backend image):
   - krok 1: ověří přes SQLAlchemy `inspect`, že v DB skutečně jsou
     tabulky dumpu (`parfem`, `objednavka`, `zakaznik`, `znacka`,
     `kategorie`) – **jinak tvrdě selže a žádný stamp neproběhne**;
   - krok 2: jen pokud `alembic_version` nic neví, stampne `0001_baseline`;
   - krok 3: `upgrade head` (na head je no-op).
   Celé je idempotentní – druhý běh je bezpečný no-op.

## Kontrola konzistence ORM ↔ migrace (offline, bez DB)

Sloupcové typy sdílí `backend/app/types.py` (`IntUnsigned`,
`SmallIntUnsigned`, `BigIntUnsigned` = `with_variant` MySQL dialekt ↔
přenositelný základ pro SQLite). Migrace `0002/0003` píší MySQL dialekty
stejného typu přímo. Po každé změně modelu přidej novou revizi
(`--autogenerate`) a vždy ověř:
```powershell
cd backend
.\.venv\Scripts\python.exe -m alembic upgrade head --sql   # DDL render bez chyby
.\.venv\Scripts\python.exe -m pytest -q                     # logika + parita ORM/testy
```
