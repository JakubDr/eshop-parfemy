# Správa schématu přes Alembic

## Produkční migrace 1.4.0 · 23. 12. 2026

Noční záloha byla obnovena na oddělené MySQL 8.4 za 2,016 s. Zkouška upgradu
s kontrolami trvala 31,611 s. Po uzavření provozu vznikl další konzistentní
dump. Ověření SHA-256, gzip, dokončení dumpu a jeho obnova za 4,230 s prošly.
Deterministický výpis dat obnovené kopie se shodoval se zdrojem. Kontrola
proběhla uvnitř školního prostředí. Původní záloha byla zachována.

První Job skončil při připojení před spuštěním Alembicu. Stav zůstal
`0003_stock_history`, bez částečného DDL. Čtecí diagnostika potvrdila
počáteční odmítnutí spojení a úspěch po osmi sekundách. Po samostatném
schválení nový Job počkal 12 sekund a před DDL ověřil cíl a data.
Ve 22:46:49 SEČ dokončil `0004_checkout` (3,855 s) a `0005_security`
(12,266 s). Obě revize proběhly právě jednou. Původní historický Job
zůstal nedotčen. Nebyl použit stamp ani downgrade.

Po každé revizi se porovnaly všechny původní řádky včetně účtů a správce,
objednávek, plateb a skladu. Zachovány původní indexy a 17 FK bez sirotků.
Výsledkem je 18 tabulek včetně Alembicu, nové tabulky byly před otevřením
prázdné, původní objednávky měly `nakup IS NULL`. `alembic check` bez rozdílů.

Aktuální revize je `0005_security`. Po [0004_checkout](CHECKOUT-V1.4.0.md#migrace-návrat-a-obnova)
přidává dvě nové tabulky `limit_pozadavku` a `email_udalost` včetně indexů.
Nemění dřívější tabulky. [Zkouška upgradu a kompatibility](SECURITY-V1.4.0.md#migrace)
platí pouze pro izolovanou místní MySQL. Downgrade 0004 i 0005 je zablokovaný
kvůli zachování objednávek a auditu. Při návratu aplikace ponechte rozšířené schéma
a zastavte zpracování zpráv i obnovu přístupu.

[Plán přechodu 1.3.0 → 1.4.0](RELEASE-V1.4.0.md) má přednost před
obecným postupem. [Lokální obnova obou revizí](TESTING-V1.4.0.md)
prošla včetně `alembic check`. Původní indexy popisují i modely.
Revize 0001 až 0005 se neměnily.

## Čerstvý vývojový svazek po `docker compose up -d --build`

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
docker compose exec backend alembic current   # očekáváme: 0005_security (head)
```

Co to dělá:
- `stamp 0001_baseline` – zapíše do `alembic_version` řádek `0001_baseline`
  bez jakéhokoli DDL. Říká tím: „to, co je v databázi teď (devět tabulek
  z dumpu), je baseline – nic z toho nevytvářej, jen to považuj za hotové“.
- `upgrade head` – aplikuje `0002_users_cart` (účty, košík, sloupce
  `objednavka.cena_dopravy` + `idempotency_klic` + backfill ceny dopravy),
  `0003_stock_history` (sklad a historie), `0004_checkout` (košíky hostů
  a údaje objednávek) a `0005_security` (limity a fronta).

## Pravidla, která při tom dodržujeme

- `stamp` **nikdy** neprováděj proti databázi, jejíž obsah neznáš – jinak
  by migrace přeskočila tabulky, které ve skutečnosti chybí.
- Dump se používá **jen** k inicializaci prázdného volumu. Jakékoli další
  změny schématu výhradně novou Alembic revizí (`--autogenerate` proti běžící
  MySQL + ruční kontrola vygenerovaného souboru).
- `docker compose down -v` by smazal data – u tohoto projektu se nepoužívá.
- Migrace se v produkčním/nasazovacím procesu spouštějí jako samostatný
  krok (viz `docs/kubernetes-plan.md` – migration Job), ne automaticky ve
  webu.

## Poznámka k backfillu `cena_dopravy`

Revize 0002 doplňuje u **starých** objednávek z dumpu cenu dopravy podle
**aktuálního** ceníku `zpusob_dopravy` – skutečnou historickou cenu tehdejšího
dne nelze z dumpu zjistit. Nové objednávky si cenu zmrazují samy ve chvíli
vytvoření, takže se jich to už netýká.

## Offline ověření (bez databáze) – vždy po úpravě migrací

```powershell
cd backend
.\.venv\Scripts\python.exe -m alembic history            # řetězec 0001 -> 0002 -> 0003 -> 0004 -> 0005
.\.venv\Scripts\python.exe -m alembic upgrade head --sql # vyrenderuje MySQL DDL na stdout
```

`--sql` nic nespouští – jen kompiluje DDL pro MySQL dialekt. Chyba v tomto
kroku znamená chybnou migraci dřív, než se vůbec sahá na databázi.

## Automatické cesty

1. CI připraví na portu 13306 dočasné schéma `qa_v140_ci`. Jen ve vstupním
   proudu změní název DB v úvodu dumpu. Následují integrační testy, označení
   baseline, upgrade, kontrola tabulek a `alembic check`. Běh CI pro 8F zatím chybí.
2. Obecný Job `k8s/jobs/migrate-job.yaml` volá `backend/k8s_migrate.sh`.
   Nový skript vyžaduje pro stamp přesně devět zdrojových tabulek bez tabulky
   revize. Prázdná revize či chyba kontroly zastaví běh. Na head se po úspěchu
   nic nemění. Při částečném DDL zastavit pokusy a prověřit objekty.
   Pro aktualizaci školy použít pouze samostatné kroky podle plánu 1.4.0.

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
