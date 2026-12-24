[![VELORA • Parfumerie – Od návrhu databáze k e-shopu](docs/showcase/velora.jpg)](https://eshop.kube.sspu-opava.cz/)

<p align="center"><strong>Česky</strong> · <a href="README.en.md">English</a></p>

<p align="center">
  <a href="https://eshop.kube.sspu-opava.cz/"><strong>Vyzkoušet&nbsp;e-shop</strong></a> ·
  <a href="https://eshop.kube.sspu-opava.cz/docs">Prozkoumat&nbsp;API</a> ·
  <a href="docs/corrected/">Školní&nbsp;model</a> ·
  <a href="https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.4.0">Vydání&nbsp;1.4.0</a>
</p>

<p align="center">
  <a href="https://github.com/JakubDr/eshop-parfemy/actions/workflows/ci.yml"><img alt="Stav CI na main" src="https://github.com/JakubDr/eshop-parfemy/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <img alt="React 19" src="https://img.shields.io/badge/React-19-162331?labelColor=25272d&amp;color=426579">
  <img alt="FastAPI a Python 3.12" src="https://img.shields.io/badge/FastAPI-Python_3.12-27665e?labelColor=25272d">
  <img alt="MySQL 8.4" src="https://img.shields.io/badge/MySQL-8.4-79552c?labelColor=25272d">
  <img alt="Kubernetes k3s" src="https://img.shields.io/badge/Kubernetes-k3s-38527a?labelColor=25272d">
</p>

# VELORA · E-shop s parfémy

Jak zabránit tomu, aby dva zákazníci koupili poslední flakon? A proč se po zdražení parfému nesmí změnit cena včerejší objednávky? VELORA vznikla jako školní návrh devíti tabulek. Dnes na ní můžete sledovat celý nákup od výběru vůně až po zápis do skladové evidence.

> **Školní demo.** Používejte smyšlené údaje. Výdejní místa i platby jsou simulované. Žádné peníze se nestrhávají a aplikace neodesílá e-maily.

[![Úvodní stránka s vůní Dior Sauvage a prvními produkty katalogu](docs/showcase/katalog.webp)](https://eshop.kube.sspu-opava.cz/)

## Vyzkoušejte nákup bez účtu

Vyberte vůni, změňte v košíku počet kusů a zvolte dopravu. U platby kartou si můžete vyzkoušet i zamítnutí a nový pokus bez zadávání údajů karty. Detail objednávky hosta otevřete jen v původním prohlížeči s uloženou cookie, nejdéle hodinu od nákupu.

![Mobilní nákup ve třech pohledech od detailu parfému přes košík po simulaci platby](docs/showcase/nakup.webp)

<details>
<summary>Krátká animovaná ukázka na mobilu</summary>

<p align="center"><img src="docs/showcase/pruchod.gif" width="310" alt="Čtyři ukázky obrazovek – katalog, detail, košík a simulátor platby"></p>

Ukázka spojuje snímky z různých testovacích průchodů.

</details>

## Z pohledu zákazníka a správce

| Zákazník · detail vůně | Správce · přehled prodejů |
|---|---|
| [![Detail parfému s cenou a dostupností](docs/showcase/detail.webp)](docs/showcase/detail.webp) | [![Přehled objednávek a tržeb na testovacích datech](docs/showcase/admin.webp)](docs/showcase/admin.webp) |

Po přihlášení se obsah košíku hosta sloučí s košíkem účtu. Můžete upravit profil i zopakovat nákup z historie objednávek. Správce sleduje tržby, vyřizuje objednávky a spravuje zákazníky, produkty i zásoby.

## Jak aplikace chrání zásoby a ceny

- **Poslední kus.** Při vytváření objednávky backend zamkne dotčené řádky v MySQL. Před odečtením zásob ověří jejich dostupnost. Opakované odeslání stejného požadavku se stejným klíčem nevytvoří druhou objednávku.
- **Historická cena.** Položka objednávky uchovává jednotkovou cenu i slevu. Pozdější změna ceníku nemění původní nákup.
- **Storno.** Aplikace eviduje změny stavu i pohyby zásob. I při souběžném stornu vrátí zboží na sklad jen jednou.
- **Expirace.** Ve školním prostředí se každých pět minut kontrolují objednávky čekající na platbu. Kontrola se nevztahuje na dobírku, osobní předání ani původní objednávky ze školního modelu.

## Architektura

```mermaid
flowchart TD
    A["Prohlížeč"] -->|HTTPS| B["Ingress"]
    B --> C["Nginx · React 19 a TypeScript"]
    C -->|/api| D["FastAPI · Python 3.12"]
    D -->|SQLAlchemy| E[("MySQL 8.4")]
    F["CronJob · expirace objednávek"] --> E
    E --> G["Denní záloha"]
```

V GitHub Actions se spouštějí testy a sestavují kontejnerové obrazy. Vydané obrazy jsou v GitHub Container Registry. Školní prostředí používá Kubernetes (k3s), dvě repliky každé aplikační vrstvy a samostatné úložiště pro MySQL.

[Frontend](frontend/src/) používá Vite 7 a vlastní CSS. [Backend](backend/app/) ověřuje vstupy pomocí Pydanticu a přistupuje k MySQL přes SQLAlchemy 2 a PyMySQL. O cenách, obsahu košíku i změnách zásob rozhoduje server.

[Architektura](docs/architecture.md) · [Nasazení a obnova](docs/deployment.md) · [Postup vydání](docs/release-checklist.md)

## Od devíti tabulek k sedmnácti

[Školní model](docs/corrected/) obsahuje **9 tabulek, 66 sloupců a 8 cizích klíčů**. Aplikace ve verzi 1.4.0 pracuje se **17 aplikačními tabulkami** (bez pomocné tabulky `alembic_version`). Přibyly mimo jiné uživatelské účty, košíky, historie skladu a fronta zpráv.

<details>
<summary>Zobrazit školní ER diagram a soubory k odevzdání</summary>

[![Chenův ER diagram s legendou kardinalit](docs/corrected/preview/ER_diagram.png)](docs/corrected/preview/ER_diagram.pdf)

[PDF](docs/corrected/preview/ER_diagram.pdf) · [Dia](docs/corrected/ER_diagram.dia) · [Workbench](docs/corrected/eshop_parfemy.mwb) · [SQL](docs/corrected/eshop_parfemy_SQL.sql) · [Zadání](docs/corrected/TEXT.docx) · [Původní archiv pouze ke čtení](docs/original/)

Školní SQL vytváří samostatné schéma. Pro aplikační databázi použijte [migrace Alembic](docs/migrations.md).

</details>

## Ověření verze 1.4.0

| Prostředí | Výsledek při přípravě vydání |
|---|---|
| pytest bez MySQL | 243 úspěšných testů včetně testů API nad SQLite |
| MySQL 8.4 | 28 integračních testů včetně souběžných operací |
| Playwright | 76 scénářů a samostatný průchod 65 vybranými scénáři s vypnutou poštou |
| Docker | Kontrola spuštění obou obrazů v CI, katalogu přes proxy a HTTP hlaviček |

[Metodika testů](docs/TESTING-V1.4.0.md) · [Výsledky CI](https://github.com/JakubDr/eshop-parfemy/actions) · [Stav projektu](docs/PROJECT_STATUS.md)

## Lokální spuštění

Z kořene repozitáře v PowerShellu s dostupným Docker Compose připravte místní konfiguraci.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

V `.env` nastavte vlastní hesla `MYSQL_PASSWORD` a `MYSQL_ROOT_PASSWORD` a přidejte náhodný podpisový klíč `JWT_SECRET_KEY`. Tajné hodnoty ponechte mimo Git. Chcete-li vyzkoušet simulaci platby kartou, nastavte před spuštěním `DEMO_PAYMENTS=true`.

```powershell
docker compose up -d --build
docker compose ps
```

**Pouze při první inicializaci prázdného svazku** počkejte, až bude služba `db` ve stavu `healthy`. Compose načte [výchozí dump](db/initdb/01-eshop_parfemy.sql) s devíti tabulkami. Na této čerstvé databázi dokončete [migrace](docs/migrations.md).

```powershell
docker compose exec backend alembic stamp 0001_baseline
docker compose exec backend alembic upgrade head
docker compose exec backend alembic current
```

Očekávaná revize je `0005_security (head)`. U existující nebo neznámé databáze příkaz `stamp` nepoužívejte. Při přechodu z verze 1.3.0 přes revize `0003 → 0004 → 0005` dodržte [postup aktualizace](docs/RELEASE-V1.4.0.md).

[Katalog](http://localhost:5173) · [Swagger UI](http://localhost:8001/docs) · MySQL na `localhost:3307`. Služby zastavíte bez odstranění dat příkazem `docker compose stop`. Příkaz `docker compose down -v` by odstranil i data.

<details>
<summary>Vývojářské testy a sestavení obrazů</summary>

Pro shodu s CI použijte Python 3.12 a Node.js 24.

V `backend/` s nainstalovanými [vývojovými závislostmi](backend/requirements-dev.txt) spusťte `python -m pytest -q`. Testy s příznakem `integration`
spusťte přes `python -m pytest -m integration` jen s proměnnou `TEST_MYSQL_URL` nastavenou na izolovanou testovací MySQL s čerstvým dumpem. Ve `frontend/` po `npm.cmd ci` spusťte
`npm.cmd run build` a `node --test tests/product-images.test.mjs`.
[Postup a výsledky včetně Playwrightu](docs/TESTING-V1.4.0.md).

### Produkční obrazy

Obrazy sestavte z kořene repozitáře. Výběr vstupů backendu omezuje
`backend/Dockerfile.prod.dockerignore`. Kontext obsahuje i šablony mimo backend.

```powershell
docker build -f backend/Dockerfile.prod -t velora-backend:1.4.0 .
docker build -f frontend/Dockerfile.prod -t velora-frontend:1.4.0 frontend
```

</details>

## Omezení školního provozu

- Ve školním demu je simulátor zapnutý pro nové objednávky s platbou kartou. Lokálně je ve výchozím nastavení vypnutý.
- Při `MAIL_MODE=disabled` nelze obnovit zapomenuté heslo e-mailem ani na žádost správce. Přihlášený uživatel může heslo změnit se znalostí současného hesla.
- Hesla chrání Argon2id. Oprávnění kontroluje backend. Registrace vždy vytvoří zákazníka, správce se zakládá přes `python -m app.cli_create_admin`.
- Registrace neověřuje vlastnictví e-mailu a hlásí obsazenou adresu. Přístupový token JWT v `sessionStorage` může při XSS uniknout.
- Přechod na 1.4.0 vyžaduje odstávku bez souběhu verzí. Destruktivní downgrade je blokovaný. Viz [plán migrace a návratu](docs/RELEASE-V1.4.0.md).

[Založení správce](docs/ADMIN_ACCOUNT.md) · [Zabezpečení účtů](docs/SECURITY-V1.4.0.md) · [Průběh nákupu](docs/CHECKOUT-V1.4.0.md)

## Vývoj projektu

| Verze | Hlavní změna |
|---|---|
| [1.4.0](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.4.0) | Nákup hosta, výdejní místa, simulace plateb a změna hesla. Nasazeno 23. 12. 2026. |
| [1.3.0](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.3.0) | Administrace zákazníků, objednávek a skladu |
| [1.2.0](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.2.0) | Produktové vizualizace a místní písma s českou diakritikou |
| [1.1.0](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.1.0) | Nová vizuální identita VELORA a mobilní navigace |
| [1.0.1](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.0.1) | Opravy ovládání katalogu, validace a českých hlášek |
| [1.0.0](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.0.0) | První vydání e-shopu |

[Kontext projektu](docs/PROJECT_CONTEXT.md) · [Pravidla vývoje](AGENTS.md) · [Historie změn](CHANGELOG.md) · [Další rozvoj](docs/ROADMAP.md) · [Práce s repozitářem](docs/github.md) · [Všechna dokumentace](docs/)

### Použití AI

Při návrhu, implementaci, testování a přípravě dokumentace mi pomáhali AI asistenti. Zadání, klíčová rozhodnutí a kontrolu výsledků jsem měl na starosti já. Produktové obrázky jsou [ilustrační vizualizace vytvořené pomocí AI](docs/PRODUCT_IMAGES.md). Galerie kombinuje snímky veřejného webu s ukázkami z testovacího prostředí.
