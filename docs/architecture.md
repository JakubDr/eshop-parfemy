# Architektura – e-shop s parfémy (Fáze 1–2 + produkční nasazení)

> **Stav (2026-12-20):** verze 1.0.0 nasazena na školním k3s clusteru
> `https://eshop.kube.sspu-opava.cz/` (node `sspu-worker-5`) – ověřeno.

## Vývojová vrstva (Docker Compose – běžný způsob vývoje)

```
Prohlížeč (React + TS + Vite dev server)
   :5173  HTTP + fetch JSON (Vite proxy /api → backend)
      |
      v
API (FastAPI + Pydantic + SQLAlchemy 2.0 sync)        Docker síť
   :8001→8000
      |
      v
MySQL 8.4 (inicializace školním dumpem)   :3307→3306
   datový svazek eshop_mysql_data (persistentní)
```

## Produkční vrstva (Kubernetes – manifest v `k8s/`, NASAZENO na školním k3s clusteru 2026-12-20)

```
Prohlížeč → Ingress (eshop.kube.sspu-opava.cz – HTTPS, nasazeno)
              ├─ /    → frontend Service :80 → nginx-unprivileged :8080
              │         (statické assety + SPA fallback + reverzní proxy /api)
              └─ /api → backend Service :80 → uvicorn :8000 (2 repliky)
                              |
                              v
                    MySQL StatefulSet :3306 (PVC 5 Gi, initdb z ConfigMap)
                    + migrační Job (alembic stamp + upgrade – idempotentní)
                    + zálohovací CronJob (mysqldump gz → PVC 2 Gi)
```
Frontend Nginx proxyuje `/api` na `backend:80` → prohlížeč mluví jen na jednu
origem, CORS se v prohlížeči vůbec neuplatní. `CORS_ORIGINS` v ConfigMapu
platí jen pro případné přímé volání API z jiné origem.

## Technologická volba + důvod

| vrstva | volba | důvod |
|---|---|---|
| Frontend | React 19 + TypeScript + Vite | požadavky zadavatele; Vite = rychlý dev i produkční build |
| Backend | Python 3.12 (obraz), FastAPI | automatické OpenAPI (`/docs`), Pydantic validace |
| ORM | SQLAlchemy 2.0 **synchronní** | žádný důvod pro async; méně riziko chyb |
| DB | MySQL 8.4 (oficiální image) | požadavek; collation `_0900_ai_ci` ve dumpu to vyžaduje |
| Migrace | Alembic (`0001→0002→0003`, head) | dump je jen baseline; změny schématu výhradně migracemi |
| Autentizace | Argon2id + JWT (HS256) | hesla s náhodnou solí a časově omezené přihlášení |
| Dev kontejnery | Docker Compose (`name: eshop-app`) | lokální prostředí; jména volumů izolovaná |
| Prod kontejnery | `Dockerfile.prod` + Kustomize | GHCR + školní K8s; manifesty bez školních specifik |

## Databázový model (14 tabulek)

```
zakaznik 1──N objednavka 1──N polozka_objednavky N──1 parfem N──1 znacka
   │1             │1──0..1 platba                  │
   1──0..1 uzivatel──1──1 kosik 1──N polozka_kosiku┘   (UNIQUE kosík×parfém)
                │
                ├──1──N historie_objednavky   (audit přechodů stavu objednávky)
                └──1──N skladovy_pohyb        (ledger zásob: prodej/příjem…)
objednavka N──1 zpusob_dopravy N──1 dopravce
```

Poznámky:
- `celkova_cena` objednávky je **počítaná kopie** – počítá backend
  (`Σ položka×cena_za_kus×(1−sleva) + cena_dopravy`). Dump ji má předpočtenou
  a data sedí. U nových objednávek ji checkout zmrazí spolu s `cena_dopravy`.
- `polozka_objednavky.cena_za_kus` je historická cena – změna ceny v katalogu
  neovlivní starou objednávku.
- `urceni` (dámská/pánská/unisex) je na `kategorie`, ne na `parfem` – do
  budoucna plánovaný přesun migrací (Fáze 4).
- `parfem.skladem` + `skladovy_pohyb`: při checkoutu se `skladem` snižuje
  zamykaným čtením (`SELECT ... FOR UPDATE` na MySQL) a zapíše se pohyb
  `prodej`; ledger je auditní stopa po každém pohybu.
- `objednavka.idempotency_klic` je chráněn **vlastnictvím**: replay stejného
  klíče cizím uživatelem je 409, ne výpočet cizí objednávky.
- `uzivatel.aktivni` + role `zakaznik/admin`; registrace vždy vytvoří
  `zakaznik`; admin vzniká jen CLI přístupem (`app.cli_create_admin`).

## API povrch (Fáze 1–2)

| metoda | cesta | význam |
|---|---|---|
| GET | `/api/health` | `{"status":"ok","db":"ok","db_check_ms":<ms>}` – API + `SELECT 1` na DB (503 když DB nesedí) |
| GET | `/api/products` | katalog s filtry, řazením, stránkováním |
| GET | `/api/products/{id}` | detail parfému (znacka + kategorie) |
| GET | `/api/brands`, `/api/categories` | seznamy + počty |
| GET | `/api/shipping` | způsoby dopravy + ceny (checkout si bere z DB, ne hardcode) |
| POST | `/api/auth/register` | registrace (vždy role zakaznik) |
| POST | `/api/auth/login` | přihlášení – JWT + profil |
| GET | `/api/auth/me` | aktuální profil |
| GET/POST/PATCH/DELETE | `/api/cart*` | košík přihlášeného uživatele (PATCH mění množství položky) |
| POST | `/api/orders` | checkout (transakce + `FOR UPDATE` + idempotency klíč) |
| GET | `/api/orders`, `/api/orders/{id}` | historie + detail (jen vlastní objednávky) |
| PATCH | `/api/admin/orders/{id}/status` | přechod stavu objednávky – **pouze administrátor** (backend to ověřuje přes `get_current_admin`; pravidla přechodů hlídá backend) |
| admin `/api/admin/*` | objednávky (seznam s hledáním/obdobím/řazením, detail, změna stavu), zákazníci (výpis, detail, úprava, deaktivace/aktivace), produkty (výpis, detail, create, editace, ruční pohyb zásoby), skladový ledger, přehled – celkem 15 endpointů od 1.3.0 (ve vývoji) | jen role admin (`get_current_admin` na každé routě) |

Vše je popsáno v OpenAPI (`/docs`). Parita frontendového klienta ↔ OpenAPI je
chráněna testem `tests/test_api_parity.py` (31 volání, žádný mrtvý endpoint).

Parametry `/api/products`: `q` (vyhledávání v názvu), `znacka_id`,
`kategorie_id`, `koncentrace`, `urceni`, `cena_min`, `cena_max`, `sort`
(`cena_asc|cena_desc|hodnoceni_asc|hodnoceni_desc|nazev_asc`), `page`,
`page_size` (1–100). Odpověď je obalená obálkou
`{items, total, page, page_size, pages}`.

## Zabezpečení (souhrn pravidel)

- Hesla uživatelů: Argon2id (19 MiB, 2 průchody, 1 vlákno). JWT HS256 s klíčem
  výhradně z prostředí (Secret v K8s); bez klíče si aplikace generuje
  dočasný – tokeny po restartu záměrně propadnou.
- JWT token žije v paměti + `sessionStorage` (přežije F5, zmizí po zavření
  tabu); nikdy cookie/localStorage → žádný CSRF útok na token.
- Role rozhoduje výhradně backend; frontend indikátor je ozdobný.
- Vlastnictví zdrojů: zákazník čte jen svoje objednávky; stav objednávek mění
  správce přes `/api/admin/*` (od 1.3.0 ve vývoji spravuje rozhraní i katalog,
  zákazníky a sklad – vždy jen s rolí admin a s ledgerem jako jedinou cestou
  ke změně zásoby).
- Validace vstupu Pydanticem (e-mail, PSČ, telefon, objemy, koncentrace) →
  422; neexistující zdroj → 404; DB down → 503.
- `SELECT ... FOR UPDATE` chrání zásoby proti dvojprodeji (na MySQL;
  SQLite testová náhrada simuluje logiku bez zámku).
- CORS pouze povolené původy; v produkci je vše na jedné origem díky
  nginx proxy.
- Logy neobsahují PII ani hesla; DSN s heslem se nevypisuje.
- K8s: neprivilegovaní uživatelé (backend uid 1000, nginx uid 101),
  `readOnlyRootFilesystem` + prázdné `emptyDir`, `capabilities: drop ALL`,
  `seccompProfile: RuntimeDefault`, NetworkPolicy default-deny + jen povolené
  hrany, Secret vytvářen mimo Git.

### Administrace 1.3.0 – provozní souvislosti

- Deaktivace zamyká účty správce a cíle v pořadí klíčů a znovu ověřuje
  oprávnění správce. Vlastní deaktivace je zakázána. Alespoň provádějící
  správce proto zůstává aktivní. Kontrola probíhá při každém požadavku.
- Deaktivace vynuluje poslední přihlášení. Do nového přihlášení API odmítá
  i předchozí JWT. Po ověření hesla se při prvním přihlášení obnoví hash
  s novou solí a tím i odvozená verze relace v JWT. Samotný hash v JWT není.
  Staré tokeny z 1.2.0 neobsahují verzi relace, proto je nutné nové přihlášení.
- Storno zamkne objednávku, platbu, položky a příslušné produkty.
  Změny stavu, platby, skladu a historie se potvrzují dohromady.
- Denní řada pracuje s UTC. Počty a hodnoty používají den vytvoření
  nestornovaných objednávek. Tržby používají den přijetí zaplacených plateb
  za nestornované objednávky. Vrácená platba z řady zmizí i zpětně.
  Platba bez data se může započítat jen do celkových tržeb.
  Stavy, nejprodávanější položky a poslední objednávky jsou za celé období.
- Vstup ve validačních chybách a parametry SQL se nevypisují. Filtr Uvicornu
  odstraňuje parametry URL z jeho přístupových logů. Administrace posílá
  jméno či e-mail pro hledání zákazníků a objednávek v hlavičce
  `X-Admin-Search` kódované přes `encodeURIComponent`. Hlavičku nelogujte.
  Kompatibilní parametr `q` zůstává pro ostatní klienty. Jejich URL může
  obsahovat e-mail. Odpovědi správce mají `Cache-Control: private, no-store`.
