[![VELORA • Perfumery – From database design to online store](docs/showcase/velora-en.jpg)](https://eshop.kube.sspu-opava.cz/)

<p align="center"><a href="README.md">Česky</a> · <strong>English</strong></p>

<p align="center">
  <a href="https://eshop.kube.sspu-opava.cz/"><strong>Try&nbsp;the&nbsp;store</strong></a> ·
  <a href="https://eshop.kube.sspu-opava.cz/docs">Explore&nbsp;the&nbsp;API</a> ·
  <a href="docs/corrected/">School&nbsp;model</a> ·
  <a href="https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.4.0">Release&nbsp;1.4.0</a>
</p>

<p align="center">
  <a href="https://github.com/JakubDr/eshop-parfemy/actions/workflows/ci.yml"><img alt="CI status on main" src="https://github.com/JakubDr/eshop-parfemy/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <img alt="React 19" src="https://img.shields.io/badge/React-19-162331?labelColor=25272d&amp;color=426579">
  <img alt="FastAPI and Python 3.12" src="https://img.shields.io/badge/FastAPI-Python_3.12-27665e?labelColor=25272d">
  <img alt="MySQL 8.4" src="https://img.shields.io/badge/MySQL-8.4-79552c?labelColor=25272d">
  <img alt="Kubernetes k3s" src="https://img.shields.io/badge/Kubernetes-k3s-38527a?labelColor=25272d">
</p>

# VELORA · Online perfume store

What happens when two customers try to buy the last bottle? And how does an order keep its original price when the catalogue changes? VELORA started as a nine-table database assignment. The working store now lets you follow a purchase from the product page to the stock ledger.

> **School demo in Czech.** Use fictional details. Pickup locations and payments are simulated. No money changes hands and the demo sends no email. The linked technical documents are in Czech.

[![Dior Sauvage and the perfume catalogue](docs/showcase/katalog.webp)](https://eshop.kube.sspu-opava.cz/)

## Try guest checkout

Choose a fragrance, adjust the quantity in your cart and select a delivery method. The card simulator lets you try a declined payment and retry without entering card details. You can view a guest order for up to one hour after purchase, only in the original browser with its cookie intact.

![Product details, shopping cart and simulated payment on mobile](docs/showcase/checkout-en.webp)

<details>
<summary>Watch a short mobile walkthrough</summary>

<p align="center"><img src="docs/showcase/pruchod.gif" width="310" alt="Catalogue, product details, cart and payment simulator"></p>

The animation combines screenshots from separate test runs.

</details>

## Customer and administrator views

| Customer · fragrance details | Administrator · sales overview |
|---|---|
| [![Fragrance details, price and availability](docs/showcase/detail.webp)](docs/showcase/detail.webp) | [![Admin dashboard with test data](docs/showcase/admin.webp)](docs/showcase/admin.webp) |

When you sign in, the store merges your guest cart with your account cart. You can edit your profile and reorder from your order history. Administrators track revenue, process orders and manage customers, products and stock.

## How the store protects stock and prices

- **The last bottle.** When placing an order, the backend locks the relevant MySQL rows and checks availability before deducting stock. Retrying the same request with the same idempotency key cannot create a second order.
- **Historical prices.** Each order line stores its unit price and discount. Later catalogue updates leave existing orders unchanged.
- **Cancellations.** The store tracks status changes and stock movements. Even if two cancellation requests arrive at the same time, the store restores stock only once.
- **Expiry.** Every five minutes, a scheduled job in the school environment checks orders awaiting payment. It skips cash on delivery, in-person handovers and legacy orders from the school database.

## Architecture

```mermaid
flowchart TD
    A["Browser"] -->|HTTPS| B["Ingress"]
    B --> C["Nginx · React 19 and TypeScript"]
    C -->|/api| D["FastAPI · Python 3.12"]
    D -->|SQLAlchemy| E[("MySQL 8.4")]
    F["Order expiry CronJob"] --> E
    E --> G["Daily backup"]
```

GitHub Actions runs tests and builds container images. Release images are published to GitHub Container Registry. The school runs two replicas each of the frontend and backend on Kubernetes (k3s), with dedicated storage for MySQL.

The [frontend](frontend/src/) uses Vite 7 and custom CSS. Nginx forwards requests under `/api/` to FastAPI with the path intact. It also proxies `/docs` and `/openapi.json`. The [backend](backend/app/) validates input with Pydantic and accesses MySQL through SQLAlchemy 2 and PyMySQL. The server controls prices, cart contents and stock changes.

[Architecture](docs/architecture.md) · [Deployment and recovery](docs/deployment.md) · [Release checklist](docs/release-checklist.md)

## From nine tables to seventeen

The [corrected school model](docs/corrected/) has **9 tables, 66 columns and 8 foreign keys**. Version 1.4.0 uses **17 application tables**, excluding `alembic_version`. Additions include user accounts, carts, stock history and a message queue.

<details>
<summary>View the school ER diagram and download the source files</summary>

[![Chen ER diagram with a cardinality legend](docs/corrected/preview/ER_diagram.png)](docs/corrected/preview/ER_diagram.pdf)

[PDF](docs/corrected/preview/ER_diagram.pdf) · [Dia](docs/corrected/ER_diagram.dia) · [Workbench](docs/corrected/eshop_parfemy.mwb) · [SQL](docs/corrected/eshop_parfemy_SQL.sql) · [Assignment](docs/corrected/TEXT.docx) · [Read-only original archive](docs/original/)

The school SQL script creates a separate schema. Use [Alembic migrations](docs/migrations.md) for the application database.

</details>

## Release checks for 1.4.0

| Environment | Result |
|---|---|
| pytest without MySQL | 243 tests passed, including API tests using SQLite |
| MySQL 8.4 | 28 integration tests passed, including concurrency checks |
| Playwright | 76 scenarios passed. A separate run covered 65 selected scenarios with email disabled. |
| Docker | CI checked that both images started, the catalogue loaded through the proxy and HTTP headers matched expectations. |

[Testing guide](docs/TESTING-V1.4.0.md) · [CI runs](https://github.com/JakubDr/eshop-parfemy/actions) · [Project status](docs/PROJECT_STATUS.md)

## Run locally

With Docker Compose installed, open PowerShell in the repository root.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

In `.env`, set your own `MYSQL_PASSWORD` and `MYSQL_ROOT_PASSWORD` and generate a random signing key for `JWT_SECRET_KEY`. Keep secrets out of Git. To try the card simulator, set `DEMO_PAYMENTS=true` before starting the services.

```powershell
docker compose up -d --build
docker compose ps
```

**Only run the following commands when initialising an empty volume for the first time.** Wait for the `db` service to report `healthy`. Compose loads the nine tables from the [initial dump](db/initdb/01-eshop_parfemy.sql). Complete the [migrations](docs/migrations.md) on this fresh database.

```powershell
docker compose exec backend alembic stamp 0001_baseline
docker compose exec backend alembic upgrade head
docker compose exec backend alembic current
```

Expect `0005_security (head)`. Never run `stamp` on an existing database or one whose history is unknown. To upgrade from 1.3.0 through revisions `0003 → 0004 → 0005`, follow the [upgrade guide](docs/RELEASE-V1.4.0.md).

[Store](http://localhost:5173) · [Swagger UI](http://localhost:8001/docs) · MySQL at `localhost:3307`. Run `docker compose stop` to stop the services and keep your data. Running `docker compose down -v` would delete the data too.

<details>
<summary>Run tests and build release images</summary>

Use Python 3.12 and Node.js 24 to match CI.

In `backend/`, install the [development dependencies](backend/requirements-dev.txt) and run `python -m pytest -q`. Run `python -m pytest -m integration` only with `TEST_MYSQL_URL` pointing to an isolated MySQL test database loaded from a fresh dump. In `frontend/`, run `npm.cmd ci`, then `npm.cmd run build` and `node --test tests/product-images.test.mjs`. See the [Playwright and testing guide](docs/TESTING-V1.4.0.md).

### Production images

Build both images from the repository root. The backend build context includes templates outside `backend/`. The file `backend/Dockerfile.prod.dockerignore` limits which files enter the build.

```powershell
docker build -f backend/Dockerfile.prod -t velora-backend:1.4.0 .
docker build -f frontend/Dockerfile.prod -t velora-frontend:1.4.0 frontend
```

</details>

## Demo limitations

- The school demo enables the simulator for new orders paid by card. Locally it is disabled by default.
- With `MAIL_MODE=disabled`, password recovery by email is unavailable, including administrator requests. Signed-in users can change their password by entering their current one.
- The backend checks permissions and hashes passwords with Argon2id. Registration always creates a customer account. Use `python -m app.cli_create_admin` to create an administrator.
- Registration reports whether an address is taken and does not verify email ownership. Cross-site scripting could expose the JWT access token in `sessionStorage`.
- The upgrade to 1.4.0 requires downtime to avoid running mixed versions. Destructive downgrades are blocked. See the [migration and rollback plan](docs/RELEASE-V1.4.0.md).

[Admin setup](docs/ADMIN_ACCOUNT.md) · [Account security](docs/SECURITY-V1.4.0.md) · [Checkout](docs/CHECKOUT-V1.4.0.md)

## Release history

| Version | Highlights |
|---|---|
| [1.4.0](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.4.0) | Guest checkout, pickup locations, simulated payments and password changes. Deployed on 23 December 2026. |
| [1.3.0](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.3.0) | Customer, order and stock management |
| [1.2.0](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.2.0) | Product visuals and locally hosted fonts with Czech characters |
| [1.1.0](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.1.0) | VELORA branding and mobile navigation |
| [1.0.1](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.0.1) | Catalogue controls, validation and Czech copy fixes |
| [1.0.0](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.0.0) | First store release |

[Project context](docs/PROJECT_CONTEXT.md) · [Development guidelines](AGENTS.md) · [Changelog](CHANGELOG.md) · [Roadmap](docs/ROADMAP.md) · [Repository guide](docs/github.md) · [All documentation](docs/)

### Use of AI

AI assistants helped with design, implementation, testing and documentation. I defined the requirements, made the key decisions and reviewed the results. The [product images](docs/PRODUCT_IMAGES.md) are AI-generated illustrations. The gallery combines screenshots from the public site and the test environment.
