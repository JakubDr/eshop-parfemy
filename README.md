# E-shop s parfémy – `eshop-app`

Nový vývojový projekt vycházející ze školního databázového návrhu
(`docs/original/`). Fáze 1 propojuje tři vrstvy: **MySQL 8.4 → FastAPI →
React/TS katalog**. Žádná data nejsou naslepo nasazená – katalog se vždy načítá
z databáze.

## Co už v této fázi je

- Docker Compose: MySQL (zdravotní kontrola + trvalý datový svazek), backend FastAPI, frontend Vite
- inicializace DB ze školního dumpu (pouze do prázdného svazku!)
- API: `GET /api/health`, `GET /api/products` (vyhledávání, filtry podle značky/kategorie/koncentrace/určení/ceny, řazení, stránkování), `GET /api/products/{id}`, `GET /api/brands`, `GET /api/categories`
- ORM modely (SQLAlchemy 2.0) + Pydantic v2 + Alembic připravený pro budoucí migrace
- katalog + detail produktu s načítáním / chybou / prázdným výsledkem, náhradou obrázků je elegantní „flakón“ (DB žádnou tabulku obrázků nemá)
- pytest (logika nad SQLite náhradou + marker `integration` pro MySQL), `tsc` kontrola typů

## Požadavky

- **Docker Desktop** (pro Windows doporučeno WSL2) – pokud není, nainstaluj ho sám(a); projekt ho nenainstaluje bez povolení.
- Volitelně pro vývoj bez Dockeru: Python 3.12+ a Node.js 20+.

## 1) Nastavení prostředí

```powershell
cd C:\Users\x\AI-Work\JinyProjekt\eshop-app
copy .env.example .env
```

Do `.env` doplň hesla – vygenerovat je můžeš třeba takto:

```powershell
-join ((65..90) + (97..122) + (48..57) | Get-Random -Count 24 | ForEach-Object {[char]$_})
```

Vygenerované hodnoty zapiš za `MYSQL_PASSWORD=` a `MYSQL_ROOT_PASSWORD=`.
Soubor `.env` **nikdy** neukládej do Gitu (je v `.gitignore`).

## 2) Spuštění

```powershell
docker compose up -d --build
docker compose ps          # všechny služby musí mít stav healthy/running
```

- katalog: http://localhost:5173
- Swagger (OpenAPI): http://localhost:8001/docs
- kontrola API + DB: http://localhost:8001/api/health
- MySQL z hostitele: `localhost:3307` (uživatelský účet `eshop_app`)

Porty: 5173 frontend, 8001 API (původních 8000 je obsazeno jiným procesem),
3307 MySQL. Přidělit je lze jinak hodnotami v `.env`.

První dostartování MySQL trvá déle – inicializuje se dump (9 tabulek + data).
`docker compose ps` hlídá `healthy`.

## 3) Testy

```powershell
# Backendová logika (nepotřebuje MySQL – SQLite náhrada):
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q

# Integrační testy nad běžící MySQL v Dockeru (až poběží `docker compose up`):
$env:TEST_MYSQL_URL = "mysql+pymysql://eshop_app:<MYSQL_PASSWORD_z_.env>@127.0.0.1:3307/eshop_parfemy"
.\.venv\Scripts\python.exe -m pytest -m integration -q
```

```powershell
# Frontend – kontrola typů a produkční build:
cd frontend
npm install
npm run typecheck
npm run build
```

## 4) Zastavení (bez smazání dat!)

```powershell
docker compose stop          # zastaví, data zůstanou v eshop_mysql_data
docker compose start         # znovu spustí se stejnými daty
```

> **Varování:** `docker compose down -v`, `docker volume prune` nebo smazání
> volumenu `eshop-app_eshop_mysql_data` **vymažou data databáze**. Na tomto
> stroji je nepoužívej – mohly by zasáhnout i volumes jiných projektů.
> Vědomý reset najdeš v `db/README.md`.

## 5) Struktura projektu

```
eshop-app/
  backend/
    app/            # FastAPI: config, db, modely, schémata, routy
    alembic/        # připravené migrační prostředí (zatím bez migrací)
    tests/          # pytest – logika + integration marker
    Dockerfile
  frontend/
    src/            # React/TS: katalog, detail, komponenty, API klient
    Dockerfile
  db/
    initdb/         # inicializační dump (pouze pro prázdný volume)
  docs/
    original/       # archiv školních podkladů (SHA-256 ověřeno)
    audit-summary.md, architecture.md, implementation-plan.md, kubernetes-plan.md
  docker-compose.yml
  .env.example      # vzor – skutečné .env nikdy do Gitu
```

## 6) Budoucí práce

Navazuj podle `docs/implementation-plan.md` (fáze 2: účty, kosík, objednávka
zapsaná do DB; fáze 3: skladový ledger; fáze 4: obrázky, recenze; fáze 5:
Kubernetes podle `docs/kubernetes-plan.md`). Zmeny schématu vždy jen
Alembic migracemi – dump už nikdy neupravuj.
