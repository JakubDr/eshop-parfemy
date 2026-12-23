# CHANGELOG

Veškeré významné změny projektu. Formát podle Keep a Changelog; datum platí pro danou verzi.

## 1.4.0 – vydáno a nasazeno 23. 12. 2026

[Vydání](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.4.0) a
[nasazení](docs/deployment.md) proběhly samostatně. Veřejný web používá
schéma 0005, nákup hosta, ukázkové platby a automatickou expiraci.
Pošta zůstává vypnutá. Aplikace nepřijímá skutečné platby.

- Při vypnuté poště vysvětlí web i administrace nedostupnost obnovy před
  zadáním údajů. V nákupu jsou čitelnější další kroky i kontakty.
- HTTPS cookies lze vynutit i za proxy. Sdílený limit hosta přežije rollback.
  Živost API a připravenost databáze mají samostatné sondy.
- Ochrana dobírky při expiraci, pozastavená předloha CronJobu, údržba
  dočasných údajů a zkouška obnovy na MySQL. Doplněny existující indexy do ORM.
- Produkční sestavení počítá se sedmi páry šablon, HTML bez ukládání a dlouhou
  cache verzovaných souborů. [Postup pro 1.4.0](docs/RELEASE-V1.4.0.md).

- Změna hesla zákazníka i správce ukončí předchozí relace. Jednorázová
  obnova zákazníka platí 30 minut. Při obnově přes administraci musí správce
  potvrdit žádost a ověřit své heslo.
- Revize `0005_security` přidává sdílené limity a frontu sedmi druhů zpráv
  s opakováním. Doručování je výchozím nastavením vypnuté.
  [Ověření a předání 8E](docs/SECURITY-V1.4.0.md).

- Čtyřkrokový nákup, úprava profilu, předvyplnění údajů a opakování nákupu.
- Košík bez registrace, sloučení při přihlášení a hodinový doklad hosta.
- Demo pobočky a boxy podle dopravy, kopie kontaktu a místa u objednávky.
- Volitelná simulace karty, historie pokusů, bezpečné storno a ruční kontrola rezervací.
- Nová revize 0004, rozšířená validace a testy MySQL i Playwright.
  [Návod, výsledky a omezení fáze 8D](docs/CHECKOUT-V1.4.0.md).

## 1.3.0 – 22. 12. 2026

### Administrace
- Přibylo 12 operací API (celkem 15) a sedm stránek. Dvě původní stránky objednávek jsou rozšířené.
- Přehled odděluje hodnotu nestornovaných objednávek od zaplacených tržeb.
  Denní graf používá datum objednání nebo přijetí platby v UTC. Nabízí 7, 30, 90 dní a vlastní období do 92 dnů.
  Součástí jsou poslední objednávky, prodeje v kusech a odkazy na nízkou (1–3 ks) a nulovou zásobu.
- Zákazníky lze hledat, řadit, stránkovat, prohlížet jejich objednávky, měnit jméno, příjmení a telefon
  a deaktivovat nebo obnovit profil. E-mail ani roli zde nelze změnit.
- Produkty lze vytvářet a upravovat včetně cen, popisů a výběru existující značky a kategorie.
  Náhledy používají lokální obrázky nebo náhradní flakon. Ruční příjem a výdej vyžadují důvod.
- Objednávky podporují hledání, řazení a filtr stavu a období. Potvrzení změny vrací celý detail včetně zákazníka.
  Storno vrací zásobu a upravuje evidenci platby. Skutečné peníze demo nepřevádí.
- Tabulky se na menších obrazovkách mění na karty. Přibyla potvrzení citlivých změn a chyby u polí.
  Ceny zachovávají i haléře.

### Opravy a provozní dopady
- Souběžná deaktivace správců nemůže odstavit posledního aktivního správce.
  Staré přihlášení po reaktivaci neožije. Po přechodu z 1.2.0 se všichni přihlásí znovu.
- Storno zamyká také platbu a produkty. Změny zásoby nemění historické jednotkové ceny.
  API odmítá nepovolené prázdné hodnoty, nadměrnou přesnost i překročení skladového limitu.
- Nová spojení s MySQL pracují v UTC. Dříve uložené časy se nepřepisují.
  Chyby validace nevracejí vstup. Přístupový log Uvicornu vynechává parametry dotazu.
  Rozhraní posílá kontaktní údaje hledaného zákazníka mimo URL. Odpovědi správce zakazují ukládání do mezipaměti.
- Beze změn schématu, migrací a závislostí. [Založení správce](docs/ADMIN_ACCOUNT.md).

### Lokální ověření 22. 12. 2026
Prošlo 206 testů SQLite, 15 testů MySQL 8.4.2, dva testy obrázků a produkční build frontendu.
Podrobnosti o Playwrightu a předchozí fázi jsou v [deníku](docs/WORK_PROGRESS.md).

## 1.2.0 – 2026-12-21

- Katalog, detail, košík a objednávky zobrazují ilustrační vizualizace 20 parfémů vytvořené pomocí AI.
  Detail umožňuje zvětšení a kampaň má samostatnou mobilní kompozici.
- Lokální Playfair Display a Manrope pokrývají českou abecedu. Filtry mají
  čitelnější řazení, sjednocené ovládací prvky a přístupné rozbalování.
- Stránka O projektu odděluje školní návrh, webovou aplikaci a provoz.
  Popis platby a názvy tabulek odpovídají schématu.
- Na mobilu mají položky objednávky samostatné řádky pro množství, cenu za kus a součet.
  Odkaz v hlavičce katalogu vede přímo do vyhledávacího pole filtrů.
- API uvádí verzi 1.2.0. Obchodní logika i schéma databáze zůstávají stejné.

## [1.1.0](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.1.0) – 2026-12-21

### Nasazení
- Školní e-shop používá backend i frontend 1.1.0 (PR #6 a #7). Nasazení proběhlo bez migrací, nejprve backend a potom frontend.
- Na veřejné adrese jsme ověřili katalog, proklik detailu, hledání, filtry a mobilní navigaci. Registraci a přihlášení jsme kontrolovali bez odeslání.

### Před vydáním
- Obrázek i název otevírají detail. Tlačítko košíku má vlastní ovládání. Pruh dema po posunu uvolní místo navigaci.
- Košík vrací `celkem_s_dopravou` podle ID dopravy. Server při vytvoření objednávky znovu načte ceny a odmítne nepodporovanou dobírku (HTTP 409). Frontend takovou volbu skryje.
- Patička odpovídá přihlášení a roli. Banner uvádí název vůně. Sjednoceny popisky registrace, opraveny české texty a zvětšeny mobilní ovladače množství.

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

### Změněno – uživatelské texty a mobilní komfort (FAZE 4B, znovuověření na reálném backendu)
- **Chybové hlášky backendu**: zákaznické `detail` texty přepsány do spisovné češtiny na vykání; pryč interní pojmy (idempotency klíč, backend, API) – např. „Košík je prázdný – přidejte prosím zboží“, „Zvolený způsob dopravy není v nabídce – vyberte prosím jiný“, „Produkt s číslem … jsme v katalogu nenašli“. Stavová kódování ani chování se nemění.
- **Texty frontendu**: sjednocené hlášky pro výpadek spojení i timeout (bez kódů a ladících dotazů); pryč žargon „checkout“ i interní poznámky o backendu z košíku a souhrnu objednávky; vysvětlení rolí účtů na přihlášení zákaznicky (bez terminologie CLI); z patičky pryč „relační databáze“ i odkaz na `/docs` – technická poznámka patří do stránky O projektu.
- **Sbalitelné mobilní filtry**: pod 760 px se pole filtrů schová za tlačítko „Filtry (N)“ (`aria-expanded`, počet aktivních filtrů); tablet i desktop beze změny.
- **Náhledy zboží v košíku a souhrnu objednávky**: miniatury produktů (SVG ilustrace nebo fotka) pro lepší orientaci při placení.
- **Kompaktní banner na mobilu**: pod 480 px se popis kampaně skrývá, scéna i paddingy zmenšeny; nákupní tlačítko má při `pointer: coarse` dotykový cíl ≥ 44 px.

### Ověřeno před závěrečnými opravami (Playwright + build, mock API – bez Dockeru/MySQL lokálně)
- `npm run build` (tsc + vite) 0 chyb; `pytest -q` 118 passed / 13 skipped (backend logika nedotčena).
- 5 rozlišení (360/390/768/1366/1920): přetečení 0, mřížka 1/1/3/4 sloupce, mobilní menu funkční.
- Fix překryvu tlačítka „Do košíku“ z 1.0.1 drží (střed tlačítka = tlačítko, desktop i mobil).
- Přístupnost: kontrast 11–19:1, `:focus-visible`, skip-link jako první fokus, `prefers-reduced-motion` respektován.
- Koloběh nákupem (synteticky): přihlášení → košík → checkout → potvrzení; administrace přechody stavů; 404; chipy filtrů; prázdný stav katalogu.
- Hostovský tok: „Do košíku“ bez přihlášení odvede na přihlášení a po něm se vrátí zpět na produkt; přídavek pak proběhne. Hero fallback: bez Diora se ukazuje název skutečné vůně.
- Závěrečné čisté ověření na čerstvé stránce: hostovské přetečení 0 na 360/390/480 (po fixu hlavičky), menu obsahuje přihlášení+registraci; přihlášený přetečení 0, menu obsahuje Moje objednávky; desktop host tlačítka ponechána.
- Screenshoty důkazu: `artifacts/velora-v1.1.0/` (41 souborů, lokální, nekommitují se).

### Ověřeno (FAZE 4B – skutečný FastAPI + MySQL 8.4.2, bez mocku; 2026-12-21)
- `pytest -q` → **118 passed, 13 skipped**; `pytest -m integration` s `TEST_MYSQL_URL` → **13 passed** na izolované DB `qa_int` (školní dump + Alembic `0001`→`head`).
- E2E Playwright (desktop 1920, mobil 390, tablet 768) proti reálnému backendu (uvicorn 8001) + DB `qa_v110` (školní dump + syntetické účty): katalog, hledání, řazení, filtry, stránkování, prázdný stav, hostovský gate, registrace s per-field validací, login/logout, košík (přidání/odebrání/změna množství), objednávka s dopravou, potvrzení, historie, administrace (seznam, detail objednávky, UI storno + ledger).
- **Parita částek UI ↔ API ↔ DB** u všech 15 objednávek: `celkem = zboží + doprava`, nulové rozdíly; platba souhlasí s celkem; administrátorský detail zobrazuje zmrazené dopravy (žádné NaN ani nuly) – nález „NaN Kč“ z mock session se na reálné MySQL **neobjevil** (příčinou byl mock, ne backend).
- Ledger: prodej i vráceni zapsány právě jednou (UI storno: čistá změna zásoby 0, 2× `vraceni`, 2× `prodej`).
- Konzole: 0 chyb krom záměrných 409/401 z negativních testů.
- Screenshoty: `artifacts/review-v1.1.0/` (22 souborů, nekommitují se).

### Neověřeno / omezení
- Žádné skutečné fotografie produktů (systém jen připraven); vložení podle `docs/PRODUCT_IMAGES.md`.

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
