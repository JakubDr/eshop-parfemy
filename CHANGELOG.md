# CHANGELOG

Veškeré významné změny projektu. Formát podle Keep a Changelog; datum platí pro danou verzi.

## [1.0.1] – 2026-12-20 (větev `fix/v1.0.1`, publikováno jako Pull Request – čeká na review/merge)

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
