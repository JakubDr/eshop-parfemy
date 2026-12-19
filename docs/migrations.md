# Správa schématu přes Alembic – návod po zpřístupnění Dockeru

Stav dosud: migrace jsou **napsané a strojem ověřené** (`alembic upgrade head --sql`
vyrenderoval kompletní MySQL DDL bez chyby), ale **neaplikované** – MySQL zatím
na stroji neběží. Pozor tedy: nic z níže uvedeného zatím nebylo provedeno
proti skutečné databázi.

## Situace po `docker compose up -d --build`

1. MySQL kontejner se při **prvním** startu sám nastartuje ze dumpu
   `db/initdb/01-eshop_parfemy.sql` (devět tabulek + data). Ten je
   inicializován **jen do prázdného volumu** `eshop_mysql_data` – při dalším
   startu už se nespouští.
2. Dump sám o sobě ale Alembic nezná – tabulka `alembic_version` neexistuje.

## Přesný postup označení baseline + aplikace rozšíření

```powershell
cd C:\Users\x\AI-Work\JinyProjekt\eshop-app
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
