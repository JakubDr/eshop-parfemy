# Slozka `db/` – inicializace databaze

## `initdb/01-eshop_parfemy.sql`

Jde o **neupravenou kopii** puvodniho skolniho dumpu
`drastik/project/eshop_parfemy_SQL.sql` (overeno SHA256, viz `docs/original/README.md`).

Obsahuje `DROP TABLE IF EXISTS` – **smi se pouzit POUZE pri prvnim startu
ciste MySQL kontejneru** (slozka je mounted do `/docker-entrypoint-initdb.d`,
ktery MySQL spousti jen kdyz je datovy volume uplne prazdny).

**Nikdy** tento skript nespoustet proti jine / existujici databazi.

## Jak to funguje v Docker Compose

1. Pri `docker compose up` se vytvori volume `eshop_mysql_data`.
2. Pokud je volume prazdny, MySQL entrypoint spusti skripty z `initdb/` ve jmenovane poradi.
3. Vysledkem je schema `eshop_parfemy` (9 tabulek, 66 sloupcu, 8 FK,
   27 CHECK, 23 indexu) vcetne vzorovych dat (10 zakazniku, 20 parfemu,
   12 objednavek, 24 polozek, 12 plateb, 4 dopravcu, 6 zpusobu dopravy, 8 znacek, 6 kategorii).
4. Pri dalsich spusteni uz volume prazdny neni – skripty se **nespusti**
   a data zustavaji zachovana.

## Obezretny reset (az opravdu budete chtit data smazat)

```powershell
docker compose down            # zastavi kontejnery (WITHOUT -v!)
docker volume rm eshop-app_eshop_mysql_data   # VEDOMY smazani datoveho volumu
docker compose up -d --build   # nova inicializace z initdb/
```

Varovani: `docker compose down -v` nebo `docker volume prune` by smazaly
i volumes jinych projektu – na tomto stroji se jim vyhneme uplne.

## Budouci zmeny schématu

Dump je jen pocatecni stav. Zadna budouci zmena se jiz ne dela dumpem,
ale **Alembic migracemi** (`backend/alembic/`). Revize `0001_baseline` je
zamerne **no-op** – schéma vzniká z dumpu, ne z migraci.

Spravny postup inicializace po importu dumpu:

1. import dumpu do ciste MySQL
2. `alembic stamp 0001_baseline` – oznaci, ze baseline je soucasti dumpu
3. `alembic upgrade head` – aplikuje `0002_users_cart` + `0003_stock_history`

Na clusteru totéž automaticky (a idempotentně) provadi migrační Job
(`backend/k8s_migrate.sh`).

> **Varovani:** `alembic stamp head` je CHYBNY postup – oznaci za hotove i
> revize `0002` a `0003`, ktere by tak **nikdy neběhly** a schéma by
> neodpovídalo kódu. Vždy stampni pouze `0001_baseline` a pak proved
> `upgrade head`.
