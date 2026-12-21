# CHANGELOG

Veškeré významné změny projektu. Formát podle Keep a Changelog; datum platí pro danou verzi.

## [1.1.0] – 2026-12-21 (větev `feature/velora-v1.1.0`, dosud nenasazeno – nasazení jen po schválení člověkem)

### Nově – redesign VELORA (profesionální vizuální identita)
- **Paleta a typografie**: hluboká tmavá základna (#0D0D0F / #17171A), teplé platinové pozadí scén, zlato #C9A66B / #E6CB98, serifové nadpisy z **čistě lokálních písem** (Didot → Georgia → Times, žádný CDN) + bezpatkové tělo (system-ui), vše vlastní CSS, žádný CSS framework, žádná nová závislost, žádné externí požadavky z prohlížeče.
- **Nová hlavička**: monogramové logo, navigace Katalog / Značky / O projektu / Košík / Moje objednávky / Administrace, plné vyhledávání přes URL (`/?q=…`), mobilní menu se 6 odkazy (44×44 px cíl).
- **Katalog**: úvodní kampaňový hero (Dior Sauvage, fallback na první produkt), skeletony při načítání, aktivní chipy filtrů se dvěma kliky k resetu, filtry a stránkování čtené z URL → sdílené odkazy a hlavičkové hledání jsou jedno.
- **Karty a detail**: výrazné karty na světlé „scéně“, související vůně na detailu, badge zásoby se skloňováním.
- **Stránka Značky** (`/znacky`) a **stránka O projektu** (`/projekt`): školní zadání, entitně relační model, 9 původních entit, vysvětlení mezilehlé tabulky položek (zmrazená cena), oddělení školního jádra od nadstavby, architektura, technologie, odkaz na repozitář, transparentní poznámka o použití AI.
- **Patička** s odkazy (SPA `Link`), **skip-link** pro klávesnici, trvalý diskrétní pruh „školní demonstrační projekt – fiktivní zboží, žádné skutečné platby“.

### Nově – vizualizace produktů a připravenost na fotografie
- **8 distinctních tvarů flakonu** (sloupek, kulatý, čtverec, sudý, klenba, kapka, oválný, šestiúhelík) × **7 palet** skla a uzávěru; každý parfém má stabilní tvar podle `parfem_id` – karty se navzájem liší, žádný „jeden tvar s jiným písmenem“.
- **Podpora skutečných fotek bez změny kódu**: `ProductImage` načítá `frontend/src/assets/products/<id>-<znacka>-<nazev>.webp` přes `import.meta.glob`; dokud fotka není, kreslí se dekorativní SVG. Seznam očekávaných souborů: `docs/PRODUCT_IMAGES.md`, pravidla v `frontend/src/assets/products/README.md`.

### Změněno
- **Odstraněn badge o stavu API/DB z hlavičky** – interní technický stav nepatří zákazníkům (zmizí i `ApiStatusBadge.tsx`).
- Verze sladěny na **1.1.0** (`frontend/package.json`, `backend/app/main.py`); titulek API „VELORA – API parfumerie“ (metadata, žádná změna chování).
- `artifacts/` (output ověřování) nově v `.gitignore` – screenshoty se nekommitují.

### Opraveno / uhlazeno
- Korektura textů: hlavička katalogu („Aktuální nabídka vůní – přehledně na jednom místě“), nadpis sekce „Poznámky na závěr“ na stránce O projektu, text na stránce Značky („vůně, jejichž“).
- Anglický nadpis „Checkout“ nahrazen češtinou „Dokončení nákupu“ (oba výskyty); adresa `/checkout` se nemění.
- Dotykové cíle: `.nav-toggle` min 44 × 44 px při `pointer: coarse` (vedle `.btn--sm`, `.chip`, `.qty`, stránkování).
- Kampaňový hero: slogan „Síla soumraku“ je vyhrazen Dior Sauvage – u fallback produktu se titulek skládá z názvu vůně (dříve se i cizí produkt tvářil jako Dior).
- Hostovská hlavička na mobilu: tlačítka „Přihlásit“ + „Registrace“ přetékala o 65 px na šířce 390 → pod 480 px skryta, do hamburger menu přidány odkazy „Přihlásit se“/„Registrace“ (jen pro hosta).

### Ověřeno (Playwright + build, mock API – bez Dockeru/MySQL lokálně)
- `npm run build` (tsc + vite) 0 chyb; `pytest -q` 118 passed / 13 skipped (backend logika nedotčena).
- 5 rozlišení (360/390/768/1366/1920): přetečení 0, mřížka 1/1/3/4 sloupce, mobilní menu funkční.
- Fix překryvu tlačítka „Do košíku“ z 1.0.1 drží (střed tlačítka = tlačítko, desktop i mobil).
- Přístupnost: kontrast 11–19:1, `:focus-visible`, skip-link jako první fokus, `prefers-reduced-motion` respektován.
- Koloběh nákupem (synteticky): přihlášení → košík → checkout → potvrzení; administrace přechody stavů; 404; chipy filtrů; prázdný stav katalogu.
- Hostovský tok: „Do košíku“ bez přihlášení odvede na přihlášení a po něm se vrátí zpět na produkt; přídavek pak proběhne. Hero fallback: bez Diora se ukazuje název skutečné vůně.
- Závěrečné čisté ověření na čerstvé stránce: hostovské přetečení 0 na 360/390/480 (po fixu hlavičky), menu obsahuje přihlášení+registraci; přihlášený přetečení 0, menu obsahuje Moje objednávky; desktop host tlačítka ponechána.
- Screenshoty důkazu: `artifacts/velora-v1.1.0/` (41 souborů, lokální, nekommitují se).

### Neověřeno / omezení
- Žádné skutečné fotografie produktů (systém jen připraven); vložení podle `docs/PRODUCT_IMAGES.md`.
- Integrační testy nad MySQL (13 marker `integration`) letos bez `TEST_MYSQL_URL` – vyžadují Docker/MySQL.
- Nasazení v1.1.0 na produkci zatím **ne** – čeká na výslovné schválení člověkem.

## [1.0.1] – 2026-12-20 (mergnuto přes PR #2/#3 do `main`, nasazeno na školní k3s + ověřeno)

### Opraveno (P0)
- **Karty produktu**: neviditelný overlay odkazu už nepolyká tlačítka „Do košíku“ – tlačítko je nad overlay (`z-index`), karta zůstává klikatelná pro navigaci. Ověřeno Playwright: klik na tlačítko přidá do košíku bez navigace.
- **Odkaz na dokumentaci API ve footeru** konečně funguje – dev proxy (Vite) i produkční nginx proxyuje /docs a /openapi.json na backend.
- **Souběžné storno administrací**: dvě současná PATCH na tutéž objednávku mohla dvakrát vrátit zboží na sklad. Přidán zámek řádku `SELECT … FOR UPDATE`; regresní test nad skutečnou MySQL 8.4.2 potvrzuje právě jeden úspěch, jeden 409, jednu položku ledgeru `vraceni` a zásobu +1 jen jednou.
- **Interní výpisy v UI**: pryč technické komentáře (obrázek, databázové příznaky „Kategorie aktivní“, UUID klíč checkoutu, název schématu v hlavičce); e-maily v backend logech maskovány.
- **404 stránka**: nestoupené `<button>` uvnitř `<Link>` nahrazeno odkazem stylizovaným jako tlačítko (validní HTML).
- **Načítání objednávek**: AbortController se konečně předává jako signál `fetchMyOrders`.

### Opraveno (P1)
- **Czech UX**: všude vykání; labely enumů (`Určení` místo chybného popisku, `Dámská/Pánská/Unisex/Dětská`); správné skloňování počtů (1 kus / 2 kusy / 5 kusů, parfém/parfémy/parfémů, objednávka/objednávky/objednávek, ~1 den / ~2 dny / ~5 dní) pomocníkem `frontend/src/cz.ts`; decentní trvalý pruh „školní demonstrační projekt“; viditelný `:focus-visible` outline.
- **Registrace, přihlášení a checkout po polích**: vlastní české hlášky pod každým polem, zvýraznění chybného pole, `aria-invalid`/`aria-describedby`, fokus na první chybné pole, zachování hodnot po neúspěchu, přepínač zobrazit/skrýt heslo (`aria-pressed`), zablokované dvojí odeslání. Chyba 409 „e-mail už je zaregistrovaný“ přistane přímo pod polem e-mail; 422 z backendu se mapuje per-field (`frontend/src/validation.ts`) – angličtina pydanticu uživateli nikdy nevytéká.
- **Bez snížení bezpečnosti**: backend validace zůstává autorita; přihlášení stále vrací obecnou hlášku (nezvěadí existenci účtu).

### Nové testy
- `backend/tests/test_mysql_concurrency.py` – souběžné storno nad MySQL 8.4.2 (marker `integration`, vlastní dočasná DB, syntetická data).
- Unit stav zůstává 118/118 + 12 skip (SQLite), integrace 13/13 (12 audit + 1 nový konkurenční test), frontend build (tsc + vite) bez chyb.

### Verze
- `backend/app/main.py` i `frontend/package.json` sladěny na **1.0.1** (dříve 0.2.0 / 0.1.0).

## [1.0.0] – 2026-12 (main `b34006e`, nasazeno na `https://eshop.kube.sspu-opava.cz/`)
- Fáze 1: katalog s filtry/stránkováním/radičením, health check s db ověřováním.
- Fáze 2: registrace/přihlášení (Argon2id + JWT), server-side košík, objednávky s idempotency klíčem, administrace pouze objednávek (PATCH stav), historie stavů + skladový ledger, Alembic migrace 0001–0003, Docker + Kubernetes (base + school overlay), CI GitHub Actions, GHCR obrazy, backup CronJob.
- Ověřeno: unit 118, integrace 12, souběžný checkout/idempotence, E2E prohlížečem, restore drill záloh.

## [0.x] – vývojové verze před release
- 0.1.0/0.2.0 byly interní štítky obrazů před prvním veřejným release; neverejné.
