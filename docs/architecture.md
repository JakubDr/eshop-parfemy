# Architektura – e-shop s parfémy (Fáze 1)

## vrstvy

```
Prohlisec (React + TS + Vite)
   :5173  HTTP + fetch JSON
      |
      v
API brana (FastAPI + Pydantic + SQLAlchemy 2.0)         Docker síť
   :8001->8000                                            |
      |                                                   v
   MySQL 8.4 (inicializováno školním dumpem)  :3307->3306
   datovy volume eshop_mysql_data (persistentni)
```

## Technologicka volba + duvod

| vrstva | volba | duvod |
|---|---|---|
| Frontend | React 19 + TypeScript + Vite | pozadavky zadavatele; Vite = rychly dev server s proxy `/api` |
| Backend | Python 3.12 (obraz), FastAPI | automaticky OpenAPI (`/docs`), Pydantic validace |
| ORM | SQLAlchemy 2.0 **synchronni** | zadny duvod pro async; sencillo pro začátek,moins riziko chyb |
| DB | MySQL 8.4 (oficiální obraz) | pozadavek; collation `_0900_ai_ci` ve dumpu to vyzaduje |
| Migrace | Alembic (pripravena, zatím bez migraci) | dump je zdrojovy stav; pozdejsi zmeny pujdou migracemi |
| Kontejnerizace | Docker Compose | lokalni prostredi; `name: eshop-app` izoluje nazvy prostoru |
| Prod | Kubernetes (zatim jen plan, viz kubernetes-plan.md) | skolsky klaster |

## Databazovy model (9 tabulek, bez zmeny oproti dumpu)

```
zakaznik 1--N objednavka 1--N polozka_objednavky N--1 parfem N--1 znacka
                          |                        |
                          1--0..1 platba           N--1 kategorie (urceni!)
objednavka N--1 zpusob_dopravy N--1 dopravce
```

Poznamky:
- `celkova_cena` objednavky je **pojistna kopia** – pocitá backend (`SUM polozka * cena * (1-sleva) + cena dopravy`). Dump ji ma predpoctenou, data sedi.
- `polozka_objednavky.cena_za_kus` je historicka cena – pri zmene ceny v katalozgu se stara objednavka nezmeni.
- `urceni` (damska/panska/unisex) je na `kategorie`, ne na `parfem` – prozatim se tak pracuje, do budoucna se planuje migrace (viz implementation-plan).

## API povrch (Fáze 1)

| metoda | cesta | vyznam |
|---|---|---|
| GET | `/api/health` | overeni API + `SELECT 1` na DB (503 kdyz DB nesedi) |
| GET | `/api/products` | katalog s filtry, řazením, stránkováním |
| GET | `/api/products/{id}` | detail parfemu vcetne znacky/kategorie |
| GET | `/api/brands` | seznam znacek + pocet parfumu |
| GET | `/api/categories` | seznam kategorii + pocet parfumu |

Parametry `/api/products`: `q` (vyhledavani v nazvu), `znacka_id`, `kategorie_id`,
`koncentrace`, `urceni`, `cena_min`, `cena_max`, `sort`
(`cena_asc|cena_desc|hodnoceni_asc|hodnoceni_desc|nazev_asc`), `page`, `page_size` (1–100).
Odpoved obaly obalkou `{items, total, page, page_size, pages}`.

## Zabezpeceni (Fáze 1 minimum)
- Hesla jen v `.env` (gitignored), aplikace ma vlastni ucet `eshop_app` (ne root).
- Vsechny dotazy pres SQLAlchemy (parametrizovane) – zadne retescove SQL.
- Validace vstupu Pydantic/FastAPI → 422, neobjeveno → 404, DB down → 503.
- CORS pouze povoleny puvod `http://localhost:5173`, metody jen GET/OPTIONS.
- Zadne PII ve logech; heslo v DSN se nevypisuje do logu.

## Budouci vrstva (Fáze 2+)
Prihlaseni (JWT/argon2), kosik + objednávka přes API (transakce + `SELECT ... FOR UPDATE`),
sprava katalogu pro admina, platebni brána, K8s manifests. Pozor na pravidlo:
zmena DB schema = vzdy Alembic migrace, nikdy editace dumpu.
