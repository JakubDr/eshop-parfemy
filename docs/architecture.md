# Architektura e-shopu VELORA 1.4.0

[Stav nasazení k 23. 12. 2026](PROJECT_STATUS.md) · [Migrace](migrations.md) · [Školní konfigurace](../deploy/student-cluster/)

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
MySQL 8.4 (školní dump + migrace Alembic)   :3307→3306
   datový svazek eshop_mysql_data (persistentní)
```

## Produkční vrstva ve školním clusteru k3s

```
Prohlížeč → HTTPS → Ingress → frontend:80 → Nginx :8080 (2 repliky)
                                           ├─ statické soubory Reactu
                                           └─ /api/, /docs, /openapi.json
                                               ↓
                                           backend:80 → Uvicorn :8000 (2 repliky)
                                               ↓
                                           MySQL :3306 (PVC 5 Gi)
```

[Školní Ingress](../deploy/student-cluster/ingress-patch.yaml) posílá všechny požadavky na frontend.
[Nginx](../frontend/nginx/default.conf.template) předává volání API a dokumentace backendu.
Prohlížeč tak pracuje s jediným původem. Migrace se spouštějí samostatně.
Plánované úlohy kontrolují expiraci objednávek každých pět minut a denně zálohují
MySQL na samostatný svazek (2 Gi). [Podrobnosti provozu](deployment.md).

## Technologická volba + důvod

| vrstva | volba | důvod |
|---|---|---|
| Frontend | React 19 + TypeScript + Vite | požadavky zadavatele; Vite = rychlý dev i produkční build |
| Backend | Python 3.12 (obraz), FastAPI | automatické OpenAPI (`/docs`), Pydantic validace |
| ORM | SQLAlchemy 2.0 **synchronní** | žádný důvod pro async; méně riziko chyb |
| DB | MySQL 8.4 (oficiální image) | požadavek; collation `_0900_ai_ci` ve dumpu to vyžaduje |
| Migrace | Alembic (`0001 → 0002 → 0003 → 0004 → 0005_security`, head) | dump je jen baseline; změny schématu výhradně migracemi |
| Autentizace | Argon2id + JWT (HS256) | hesla s náhodnou solí a časově omezené přihlášení |
| Dev kontejnery | Docker Compose (`name: eshop-app`) | lokální prostředí; jména volumů izolovaná |
| Prod kontejnery | `Dockerfile.prod` + Kustomize | GHCR + školní K8s; manifesty bez školních specifik |

## Databázový model (17 aplikačních tabulek)

| Oblast | Tabulky |
|---|---|
| Školní katalog | `parfem`, `znacka`, `kategorie` |
| Zákazníci a nákup | `zakaznik`, `objednavka`, `polozka_objednavky`, `platba` |
| Doprava | `zpusob_dopravy`, `dopravce` |
| Účty a košíky (0002) | `uzivatel`, `kosik`, `polozka_kosiku` |
| Pohyby a historie (0003) | `skladovy_pohyb`, `historie_objednavky` |
| Nákup hosta (0004) | `kosik_hosta` |
| Sdílené limity a fronta zpráv (0005) | `limit_pozadavku`, `email_udalost` |

Prvních devět tabulek popisuje [školní model](corrected/). Vazby aplikace
definují [modely SQLAlchemy](../backend/app/models.py). Pomocná tabulka
`alembic_version` eviduje revizi schématu a do počtu se nezahrnuje.

- `celkova_cena` objednávky je **počítaná kopie** – počítá backend
  (`Σ (počet × cena_za_kus × (1 − sleva_procent / 100)) + cena_dopravy`). Dump ji má předpočtenou
  a data sedí. U nových objednávek ji checkout zmrazí spolu s `cena_dopravy`.
- `polozka_objednavky.cena_za_kus` je historická cena – změna ceny v katalogu
  neovlivní starou objednávku.
- `urceni` (dámská/pánská/unisex) je v tabulce `kategorie`.
- `parfem.skladem` + `skladovy_pohyb`: při checkoutu se `skladem` snižuje
  zamykaným čtením (`SELECT ... FOR UPDATE` na MySQL) a zapíše se pohyb
  `prodej`; ledger je auditní stopa po každém pohybu.
- `objednavka.idempotency_klic` brání duplicitám. Při opakování požadavku server ověřuje i vlastnictví objednávky.
- `uzivatel.aktivni` + role `zakaznik/admin`; registrace vždy vytvoří
  `zakaznik`; admin vzniká jen CLI přístupem (`app.cli_create_admin`).

## Vybrané operace API

| metoda | cesta | význam |
|---|---|---|
| GET | `/api/health` | `{"status":"ok","db":"ok","db_check_ms":<ms>}` – API + `SELECT 1` na DB (503 když DB nesedí) |
| GET | `/api/products` | katalog s filtry, řazením, stránkováním |
| GET | `/api/products/{id}` | detail parfému (znacka + kategorie) |
| GET | `/api/brands`, `/api/categories` | seznamy + počty |
| GET | `/api/shipping` | způsoby dopravy + ceny (checkout si bere z DB, ne hardcode) |
| POST | `/api/auth/register` | registrace (vždy role zakaznik) |
| POST | `/api/auth/login` | přihlášení – JWT + profil |
| GET/PATCH | `/api/auth/me` | čtení a úprava profilu |
| POST | `/api/auth/password` | změna vlastního hesla |
| GET/POST/PATCH/DELETE | `/api/guest/cart*` | košík hosta |
| POST | `/api/guest/merge` | sloučení košíků po přihlášení |
| POST | `/api/guest/orders` | objednávka bez registrace |
| GET | `/api/guest/orders/{oid}` | detail s platným dokladem hosta |
| POST | `/api/orders/{oid}/simulation`, `/api/guest/orders/{oid}/simulation` | simulace platby kartou |
| GET/POST/PATCH/DELETE | `/api/cart*` | košík přihlášeného uživatele (PATCH mění množství položky) |
| POST | `/api/orders` | checkout (transakce + `FOR UPDATE` + idempotency klíč) |
| GET | `/api/orders`, `/api/orders/{id}` | historie + detail (jen vlastní objednávky) |
| PATCH | `/api/admin/orders/{id}/status` | přechod stavu objednávky – **pouze administrátor** (backend to ověřuje přes `get_current_admin`; pravidla přechodů hlídá backend) |
| GET/POST/PATCH | `/api/admin/*` | přehled, objednávky, zákazníci, produkty a sklad pro správce |

Úplný přehled poskytuje OpenAPI (`/docs`). [Test shody](../backend/tests/test_api_parity.py)
ověřuje vybrané metody a cesty klienta proti OpenAPI.

Parametry `/api/products`: `q` (vyhledávání v názvu), `znacka_id`,
`kategorie_id`, `koncentrace`, `urceni`, `cena_min`, `cena_max`, `sort`
(`cena_asc|cena_desc|hodnoceni_asc|hodnoceni_desc|nazev_asc`), `page`,
`page_size` (1–100). Odpověď je obalená obálkou
`{items, total, page, page_size, pages}`.

## Zabezpečení (souhrn pravidel)

- Hesla uživatelů: Argon2id (19 MiB, 2 průchody, 1 vlákno). JWT HS256 s klíčem
  z prostředí (Secret v K8s). Při `SECURE_COOKIES=true` je sdílený klíč povinný.
  Při místním vývoji bez klíče se generuje dočasný klíč pro každý proces.
- Přihlášený klient ukládá JWT do paměti a `sessionStorage`. Při XSS může token uniknout.
  [Košík a doklad hosta](CHECKOUT-V1.4.0.md) používají samostatné cookies HttpOnly.
  [Obnova hesla](SECURITY-V1.4.0.md) je při `MAIL_MODE=disabled` vypnutá.
- Role rozhoduje výhradně backend; frontend indikátor je ozdobný.
- Vlastnictví zdrojů: zákazník čte jen svoje objednávky; stav objednávek mění
  správce přes `/api/admin/*`. Správce také spravuje katalog, zákazníky a sklad.
  Každou změnu zásoby doprovází zápis skladového pohybu.
- Validace vstupu Pydanticem (e-mail, PSČ, telefon, objemy, koncentrace) →
  422; neexistující zdroj → 404; DB down → 503.
- `SELECT ... FOR UPDATE` chrání zásoby proti dvojprodeji (na MySQL;
  SQLite testová náhrada simuluje logiku bez zámku).
- CORS dovoluje pouze nastavené původy. Do protokolů nepatří osobní údaje,
  hesla, připojovací řetězce, cookies ani autorizační hlavičky.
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
