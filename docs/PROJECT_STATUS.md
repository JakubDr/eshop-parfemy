# PROJECT_STATUS – VELORA, 23. 12. 2026

## Fáze 8H – veřejná VELORA 1.4.0

[Veřejné demo](https://eshop.kube.sspu-opava.cz/) bylo ověřeno 23. 12. 2026
ve 22:49:11 SEČ po řízené odstávce 7 minut 34 sekund. [Vydání](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.4.0)
na `b8aa642`, [konfigurace #14](https://github.com/JakubDr/eshop-parfemy/pull/14)
na `5ff1aff`, [CI](https://github.com/JakubDr/eshop-parfemy/actions/runs/51444181891) 4/4.
Obě obnovy, zkouška upgradu a [produkční migrace](migrations.md) prošly.
Původní záznamy včetně správce zůstaly zachované. [Stav replik a plánovače](deployment.md).

**Ověřeno veřejně** · HTTPS, API 1.4.0, katalog a fotografie, hledání a filtr značky,
detail, navigace, prázdný košík hosta, ochrana účtu i administrace, vypnutá obnova
a místní validace registrace a přihlášení. Playwright 1440 × 900, 768 × 1024
a 390 × 844 bez přetečení a chyb konzole. První mobilní kontrola přerušila
načítání při navigaci. Po vyčkání na značky proběhla bez síťových selhání.
Chrome DevTools potvrdily cache a načtení nových souborů.

**NOT VERIFIED v produkci** · přihlášení stávajícího správce, změny hesel,
vystavení cookies při zápisu, objednávka, simulace a vrácení zásob při skutečné
expiraci. Produkční test nevytvářel účty ani objednávky. Zápisové scénáře pokrývá
[izolovaná zkouška](TESTING-V1.4.0.md).

## Archiv fáze 8F – stav před vydáním

Výchozí větev `feature/velora-customer-v1.4.0` na `0e4f63b`, main `c58d1c4`.
Veřejná verze podle posledního záznamu 1.3.0. Aplikace a OpenAPI na větvi uvádějí 1.4.0.

**VERIFIED lokálně** · 243 testů bez MySQL, 28 integračních, build, typy QA,
dva testy obrázků a Playwright 76/76 v testovacím režimu pošty.
S vypnutou poštou 65/65 vybraných scénářů a prázdná fronta.
Obě obnovy i upgrade zachovaly 103 řádků, 17 FK a původní indexy.
Alembic nehlásí rozdíly. Dva místní procesy sdílely přihlášení a oba
zneplatnily původní relaci po změně hesla. [Podrobnosti](TESTING-V1.4.0.md).

**Neověřeno v 8F** · CI, sestavení a běh produkčních obrazů, hlavičky živého
Nginxu, školní cluster, konfigurace proxy a aktuální záloha školy. Vydání čeká
na ověření obou kontejnerových obrazů v CI a schválení. Migrace vyžaduje navíc samostatné
[provozní kontroly a odstávku](RELEASE-V1.4.0.md). SMTP zůstává vypnuté.

## Historická veřejná vydání

Údaje přeneseny z místních záznamů `e91fd4c` a `81ac39d`. Větve zůstaly samostatné.
[Revize a digesty pro návrat](deployment.md) platí k uvedeným datům.

- **1.3.0, 22. 12.** PR #11, tag na `7e87734`, [publikace](https://github.com/JakubDr/eshop-parfemy/actions/runs/51153268597),
  PR #12 na `c58d1c4`. Bez migrace, repliky 2/2 + 2/2, DB 1/1, shoda
  podpisového klíče a digestů. Poslední záloha hlášená ve 03:00:12 SEČ.
  Katalog 20 položek, anonymní administrace 401, aktivní správce nezjištěn.
  Po načtení starého JS pomohl čistý profil. Globální logy Ingressu a obnova
  školní zálohy nebyly ověřeny.
- **1.2.0, 21. 12.** PR #9 na `6bfcccd`, [publikace](https://github.com/JakubDr/eshop-parfemy/actions/runs/50890858660),
  PR #10 na `f918d6a`. Aktualizovány oba obrazy bez migrace a návratu.
  Obě služby 2/2, DB 1/1. Na desktopu i mobilu ověřeny dvě stránky katalogu,
  42 WebP, čtyři místní fonty a navigace. Starší relace použila uložené HTML.

## Archiv lokálních fází

Následující údaje popisují vždy tehdejší stav včetně tehdy otevřených bodů.

## Fáze 8E – lokální 1.4.0, nevydáno (23. 12. 2026)

Změna hesla, zákaznická obnova, fronta e-mailů a sdílené limity jsou na
vývojové větvi. Ověřeno 241 testů bez MySQL, 25 integračních na MySQL 8.4.2,
76 scénářů Playwright, build frontendu a typová kontrola QA. Přechod z 0003
přes 0004 na 0005 zachoval 103 řádků i přihlášení. SMTP zůstává vypnuté,
skutečné doručení nebylo zkoušeno. [Předání pro 8F](SECURITY-V1.4.0.md).

## Fáze 8D – lokální 1.4.0, nevydáno (23. 12. 2026)

Nákup hosta, výdej a simulace jsou součástí vývojové větve. Ověřeno na
izolované MySQL 8.4.2 včetně migrace 0003 → 0004 a zkoušky starého backendu.
Prošlo 24 integračních testů, 17 kontrol bez DB, 72 scénářů Playwright a build.
Podrobnosti i otevřené provozní body uvádí [předání 8D](CHECKOUT-V1.4.0.md).
Další části jsou historické výsledky příslušných fází.

## Fáze 8A – zákaznická fronta (rozpracováno, NENÍ vydáno – 23. 12. 2026)

- Na vývojové větvi `feature/velora-customer-v1.4.0` (6 commitů, poslední
  `abc748a`) je zákaznická fronta dokončena česky: registrace, přihlášení,
  košík navázaný na účet, čtyřkrokový checkout, potvrzení objednávky,
  Můj účet, historie, detail objednávky s opakováním nákupu. Verze kódu
  zůstává 1.3.0 – vydání tagem i nasazení vyžadují souhlas člověka.
- **VERIFIED** strojem: `pytest -q` 222 prošlo / 15 přeskočeno,
  `pytest -m integration` na MySQL 8.4.2 (`qa_v140`) 15 prošlo,
  `npm.cmd run build` prošel (85 modulů, JS 413,72 kB).
- **VERIFIED** E2E (Playwright, 1440×900 i 390×844): objednávky #13 a #14
  vznikly skrz API, platba zůstala `cekajici`, košík se vyprázdnil,
  PSČ `123 45` s mezerou prošlo, chybné `1234` dostalo chybu po poli;
  chyby v konzole 0, horizontální přetečení 0 px, trefné plochy ≥44 px.
  Doklady: `artifacts/customer-v1.4.0/` (gitignore), popis předání
  [HANDOFF-V1.4.0.md](HANDOFF-V1.4.0.md).
- **NENÍ ověřeno** a zatím ani navrženo k release: odesílání e-mailů
  (šablony v `emails/` jsou jen podklad, SMTP chybí), flow obnovy hesla
  (šablona existuje, endpoint ne), výdejní místa (jen DEV prototyp).
- Demo stránky `/demo/platba` a `/demo/vydajna` jsou podmíněné
  `import.meta.env.DEV` – v produkčním `dist` nejsou (ověřeno rešerší).

## Fáze 7C – vydání 1.3.0

Aplikace a zámek npm uvádějí 1.3.0. Výchozí produkce 1.2.0 byla ověřena
přes HTTPS. Obě repliky používají shodný klíč z prostředí. Schéma se nemění.
[Postup nasazení](deployment.md) odděluje vydání od aktualizace obrazů.

## Fáze 7B – lokální kontrola administrace (22. 12. 2026)

- 1.3.0 zůstává nevydaná. Kód hlásí 1.2.0. Produkce nebyla kontaktována.
- Prošlo 206 testů SQLite, 15 testů MySQL 8.4.2, dva testy obrázků a build.
  Playwright na třech rozlišeních ověřil devět stránek a nákup se stornem.
  [Pracovní deník](WORK_PROGRESS.md) obsahuje rozsah ověření a známá omezení.
- Ochrana posledního správce je založena na zamčení účtů a opětovné kontrole
  oprávnění. Deaktivace vyžaduje po obnově nové přihlášení. Po vydání se
  uživatelé s předchozím formátem tokenu rovněž přihlásí znovu.
- [Založení správce](ADMIN_ACCOUNT.md) prošlo v testovacím prostředí.
  Před vydáním zbývá sjednotit verze v aplikaci, ověřit finální sestavení
  a při schválené provozní kontrole ověřit sdílení klíče a ochranu osobních údajů
  z vyhledávání v přístupových protokolech proxy.

## Fáze 7A – administrace 1.3.0 (příprava, NENÍ vydáno ani nasazeno – 2026-12-22)

- Na vývojové větvi `feature/velora-admin-v1.3.0` (commity `8d39deb` backend,
  `03c4384` frontend) je rozšířená administrace: zákazníci, produkty/sklad,
  přehled a filtrované objednávky. Verze kódu zůstává 1.2.0, 1.3.0 je zatím
  jen položka CHANGELOGU – vydání tagem i nasazení vyžadují souhlas člověka.
- **VERIFIED** strojem: `pytest -q` 191 prošlo / 13 přeskočeno (čerstvě
  přeběhnuto 22. 12. večer), `pytest -m integration` na MySQL 8.4.2 13 prošlo,
  `npm.cmd run build` prošel, `test_api_parity.py` hlídá 31 volání `api.ts`
  proti OpenAPI. Žádná změna schématu ani migrace.
- **VERIFIED** E2E (Playwright + portabilní MySQL 8.4.2, `qa_v130`):
  - objednávky: hledání `qa130` zúžilo 16 na 3, okno od 15. 12. vybralo
    #15 a #14, řazení podle ceny sestupně sedí, reset filtrů vrací 16;
  - přechody #14: Nová → Zaplacena (platba zaplacena) a poté Stornováno –
    exactly-once vrácení +2 ks do ledgeru, platba vrácena, historie sedí,
    koncový stav blokuje další změny;
  - zákazníci: 14 řádků, hledání `qa130` → 2, deaktivace zablokovala přihlášení
    (přihlášení 403), po obnově opět 200 s tokenem role zakaznik;
  - produkty: hledání `sauvage` → 1, ruční zásoba +5 ks s důvodem zapsána
    jako příjem (stav po 21), nový produkt #21 založen s počátečním příjmem
    +5 ks, badge nízká zásoba u 3 ks;
  - sklad: ledger 10 pohybů (Prodej/Příjem/Vrácení), poznámky s důvody,
    odkazy na objednávky;
  - nákupní regrese: zákaznické rozhraní vytvořilo objednávku #17
    (2 859 Kč = 2 790 Kč zboží + 69 Kč dobírka), košík se vyprázdnil,
    administrace ji ihned vidí v seznamu i v kartách přehledu.
- **VERIFIED** rozlišení 1440×900, 768×1024, 390×844: přetečení stránky
  nulové na všech stránkách administrace, mobilní menu obsahuje odkaz
  Administrace, chyby konzoly nulové (záporné výsledky pouze ze záměrných
  testovacích požadavků).
- Produkční databáze ani školská infrastruktura nebyly nijak zasaženy. Screenshoty
  zůstávají lokálně v `artifacts/admin-v1.3.0/` (mimo Git).

## Fáze 6C – ověření verze 1.2.0 před vydáním

- Frontend a FastAPI mají verzi 1.2.0. Změna backendu se omezuje na číslo verze.
  Produkční build má 2 125 692 B včetně lokálních obrázků a písem.
- Prošlo 119 testů SQLite, 13 integračních testů na MySQL 8.4.2 a oba testy
  mapování a rozměrů obrázků. TestClient vydal upozornění na zastarávající integraci s httpx.
- Playwright s reálným API a izolovanou kopií lokální MySQL ověřil vyhledávání,
  detail, mobilní menu, registraci, přihlášení, změnu počtu kusů, dopravu,
  nákup, historii a administrátorské storno. Dva kusy za 6 380 Kč a doprava
  za 79 Kč daly 6 459 Kč. Zásoba se změnila z 18 na 16 a po stornu zpět na 18.
- Před nasazením běžela verze 1.1.0, oba Deploymenty měly 2/2 repliky
  a databáze 1/1. Poslední úspěch úlohy mysql-backup byl 21. 12. v 02:00:08 UTC.
  Vydání obrazů a změna školního overlaye následují samostatně.

## Fáze 6B – předchozí lokální kontrola frontendu 1.2.0

- Build prošel. Celý výstup včetně obrázků a písem má 2 124 377 B.
  `node --test frontend/tests/product-images.test.mjs` prošel ve dvou testech.
- Playwright MCP v Chromiu ověřil 360 × 800, 390 × 844, 768 × 1024,
  1366 × 768 a 1920 × 1080. Finální průchod katalogem proběhl bez chyb
  konzole a přetečení stránky. Všech 42 WebP se dekódovalo.
- Původní nadpis požadoval 600, Chromium zde vybralo Georgia Bold.
  Chybějící glyfy se nepotvrdily. Po změně vykreslily oba lokální fonty
  všechny kontrolní české znaky a fráze bez náhradního písma.
- Skutečné FastAPI 1.1.0 s testovací SQLite v paměti a ukázkovým katalogem
  obsloužilo filtry, řazení, stránkování, registraci, košík, dopravu,
  vytvoření objednávky a historii. Nákupy používaly syntetická data.
  Při původním sdílení spojení se objevila přechodná 404. V závěrečném
  testu s frontou přístupů k SQLite se neopakovala.
- Ověřeno kliknutí na obrázek i název, samostatné tlačítko košíku, mobilní
  menu po scrollování, zvětšení, Escape i návrat fokusu. Vyprodané ID 1
  a chybu načtení WebP simuloval Playwright.
- Bez ověření v MySQL, v přihlášené administraci a na produkci.
  Deset lokálních snímků je v `artifacts/visual-v1.2.0/` mimo Git.

## VELORA 1.1.0 v provozu od 21. 12. 2026

- [Vydání](https://github.com/JakubDr/eshop-parfemy/releases/tag/v1.1.0) odpovídá commitu `9c19d54` (PR #6). Nastavení obrazů je na `main` v `b397e7a` (PR #7). CI obou merge commitů a publikace na GHCR prošly.
- [Veřejný e-shop](https://eshop.kube.sspu-opava.cz/) v namespace `hodiny` má 2/2 připravené repliky každé služby. Digesty podů souhlasí s GHCR. API 1.1.0 vrací `db: ok` a ve schématu košíku má `celkem_s_dopravou`.
- Po prvním rolloutu backendu překročil veřejný dotaz na katalog 12 s. Následoval návrat na 1.0.1. Po druhém rolloutu a krátké prodlevě prošly dvě kontroly API i katalogu. Potom proběhla aktualizace frontendu. Příčina timeoutu nebyla potvrzena.
- Záloha `mysql-backup-29963640` skončila úspěšně 21. 12. 2026 ve 03:00 SEČ. Log potvrdil soubor, obnovu jsme při vydání netestovali. Oba PVC zůstaly připojené ve stavu `Bound`.
- Playwright na 1440 × 940 a 390 × 844 ověřil veřejné rozhraní. V čisté relaci prošly prokliky, vyhledávání, filtr značky, menu před i po posunu a zobrazení formulářů bez odeslání. Žádné chyby konzole ani neúspěšné požadavky. Původní relace zobrazila VELORU po obnovení. Pět snímků je lokálně v `artifacts/v1.1.0-production/`.

### Předchozí kontrola verze 1.1.0
- **Co je**: kompletní frontend redesign VELORA (paleta, typografie, hlavička,
  karty, detail, mobilní menu, patička), vizualizační systém flakonů + připravenost
  na fotografie, stránky Značky a O projektu, skip-link, demo pruh. Detail v
  `CHANGELOG.md` a `docs/WORK_PROGRESS.md`.
- **Verze**: `frontend/package.json` i `backend/app/main.py` = **1.1.0**.
- Nový frontend při dokončení nákupu vyžaduje backend s polem `celkem_s_dopravou`. Databázové schéma se nemění.
- Fáze 4C zahrnovala 119 unit a 13 integračních testů, shodu cen šesti doprav, storno a vrácení zásob v izolované MySQL. Frontend 1.0.1 s novým API zobrazil košík a po odmítnutí nepodporované dobírky zachoval položky.
- **Původní commity redesignu**
  `7e28ec2` redesign + vizualizace (19 souborů), `2c32f7e` verze + dokumentace + Skills,
  `cb16a82`/`c760e7c` drobné opravy a doplnění ověření, `7071919` typografie čistě lokální,
  `be276a8` „Dokončení nákupu“, `9c854cc` korektura dokumentace, `354474b` synchronizace
  dokumentace na 1.1.0, `6dd8cc0` dynamický titulek hero fallbacku, `8e84299` fix hostovské
  hlavičky na mobilu (přihlášení/registrace do hamburger menu), `838057d`/`8fdbfe9` dokumentace,
  `fix(backend)` zákaznické hlášky, `fix(frontend)` texty bez žargonu,
  `feat(frontend)` mobilní filtry + náhledy zboží.
- **VERIFIED před závěrečnými opravami (2026-12-21)**:
  - `npm run build` (tsc --noEmit + vite) → **bez chyb**, 70 modulů, CSS 34,7 kB, JS 343,6 kB (gzip 106 kB);
  - `pytest -q` (SQLite unit) → **118 passed, 13 skipped** – backend logika nedotčena;
  - Playwright (mock API, syntetická data): přetečení 0 na 360/390/768/1366/1920,
    mřížka 1/1/3/4 sloupce, mobilní menu 6 odkazů, hero + skrytí při filtrech,
    chipy z URL, prázdný stav katalogu, překryv tlačítka „Do košíku“ (fix 1.0.1) drží,
    kontrast 11–19:1, `:focus-visible`, skip-link první fokus,
    `prefers-reduced-motion` respektován, touch-cíle ≥ 44 px při `pointer: coarse`,
    koloběh přihlášení→košík→checkout→potvrzení, administrace přechody stavů,
    404, stránka Značky (8 karet), stránka O projektu – **0 chyb konzole**;
  - hostovský tok: „Do košíku“ od hosta → `/prihlaseni` → po přihlášení návrat na
    produkt a přídavek proběhne (badge souhlasí); hero fallback: bez Dioru se
    titulek jmenuje podle skutečné vůně (žádný cizí produkt se netváří jako Dior);
  - fix hostovské hlavičky na mobilu: pod 480 px skryta tlačítka „Přihlásit“ +
    „Registrace“ (přetékala o 65 px na 390), do hamburger menu přidány odkazy
    „Přihlásit se“/„Registrace“ jen pro hosta; čisté ověření na čerstvé stránce:
    host přetečení 0 na 360/390/480, menu obsahuje přihlášení+registraci;
    přihlášený přetečení 0, menu obsahuje Moje objednávky; desktop host tlačítka ponechána;
  - screenshoty důkazu: `artifacts/velora-v1.1.0/` (41 souborů, nekommitují se).
- **VERIFIED (2026-12-21, FAZE 4B – skutečný backend + MySQL, bez mocku)**:
  - `pytest -m integration` s `TEST_MYSQL_URL` → **13 passed** na izolované
    MySQL 8.4.2 (port 13306, DB `qa_int` – školní dump + Alembic `0001`→`head`);
  - E2E Playwright proti reálnému uvicorn (port 8001) + DB `qa_v110` (školní
    dump + syntetické účty pro prohlížeč): katalog, hledání, řazení, filtry,
    stránkování, prázdný stav, registrace s per-field validací, login/logout,
    košík s náhledy, objednávka s dopravou, historie, administrace + UI storno;
  - parita částek UI ↔ API ↔ DB u všech 15 objednávek (`celkem = zboží +
    doprava`, platba = celkem), ledger prodej/vrácení exactly-once, administrátorský
    detail školní objednávky #1 bez NaN (5 189 Kč / 109 Kč) – nález „NaN Kč“
    z mock session nebyl reálnou chybou backendu;
  - mobil 390×844: sbalitelné filtry za tlačítkem „Filtry“, hamburger menu,
    hledání přes filtry, košík i dokončení nákupu bez přetečení; tablet 768:
    3 sloupce, filtry rozbalené; konzole 0 chyb krom záměrných 409/401;
  - screenshoty: `artifacts/review-v1.1.0/` (22 souborů, nekommitují se).
- **NOT VERIFIED**:
  - vložení skutečných fotografií – žádné fotky nejsou k dispozici (postup:
    `docs/PRODUCT_IMAGES.md`);
  - (původní bullet „chybí TEST_MYSQL_URL“ platil jen pro jarní mock-stav; FAZE 4B
    integration ověřila na portabilní MySQL 8.4.2, viz blok výše);
- **Prostředí ověření**: mock-fáze běžela na `vite preview` (slouží `dist/`) +
  Playwright MCP s API mocknutým na úrovni prohlížeče. FAZE 4B pak běžela na
  portabilní MySQL 8.4.2 (port 13306, izolované DB `qa_int`/`qa_v110`), reálném
  uvicorn (8001) a vite dev serveru (5173). Žádná produkce, žádný kubectl.

## Historie – stav k verzi 1.0.1 (2026-12-20)
- Hlavní větev `main` @ `b34006e` = **v1.0.0 nasazeno** na `https://eshop.kube.sspu-opava.cz/` (GHCR obrazy, release na GitHubu, health JSON `{"status":"ok","db":"ok","db_check_ms":…}`).
- Větev `fix/v1.0.1` obsahující opravy verze 1.0.1 (viz CHANGELOG) byla **mergnuta do `main` přes Pull Request (#2/#3) a nasazena**; `main` @ `1904e51`, produkce běžela na 1.0.1. (Tento řádek byl původně psán „čeká na review“ – zastaralý.)
- `docs/original/` nezměněno.

### Testy (VERIFIED na izolované MySQL 8.4.2, 2026-12-20)
- **Unit (SQLite, in-memory)**: `pytest -q` → **118 passed, 13 skipped** (12 integrace + 1 konkurenční test se skipuje bez MySQL). Pokrytí 92 % (pytest-cov, lokální).
- **Integrace (skutečná MySQL 8.4.2, port 13306, izolovaně)**: `pytest -m integration` s `TEST_MYSQL_URL` → **13 passed** na čerstvé kopii školního dumpu (`qa_int`): 12 auditních (tabulky, počty, joins, součty objednávek) + **1 nový regresní test souběžného storna** `test_dva_soubtezni_storna_vrati_zasobu_prave_jednou` – dvě vlákna volají `update_status` přes barrier; výsledek: právě jeden 200 + jeden 409, právě jeden ledger `vraceni`, zásoba +1 jen jednou, jedna historie, platba `odmitnuta`.
- **Frontend build**: `npm.cmd run build` (tsc --noEmit + vite) → **bez chyb**, 66 modulů, CSS 21.9 kB, JS 320 kB (gzip 99 kB).
- **Playwright E2E (prohlížeč, desktop 1280×800 + mobil 390×844, 2026-12-20)** – vše VERIFIED:
  - klik na „Do košíku“ na kartě → badge 1, URL zůstává `/` (P0 overlay fix);
  - `/docs` přes Vite proxy → Swagger UI (titulek „E-shop s parfémy – API - Swagger UI“);
  - prázdná registrace → 4 chyby pod poli + fokus na `#reg-jmeno`;
  - špatný e-mail + slabé heslo → vlastní hlášky per-field + `aria-invalid` na `#reg-email`/`#reg-heslo`; přepínač hesla `password↔text`;
  - duplicitní registrace → 409 chybová hláška pod polem e-mail + fokus;
  - špatné heslo u přihlášení → obecná hláška (hodnoty zůstávají v poli);
  - nákupní koloběh: prázdná adresa checkoutu → 3 chyby + fokus na `#co-ulice`; odhad dodání skloňován („~1 den“, „~2 dny“); UUID klíč v UI nenalezen (hasUuid=false); validní adresa → objednávka #14 + banner „Vaše objednávka #14 byla úspěšně vytvořena“;
  - administrace: storno #14 → pill „Stornována“, historie „Nová → Stornována“, koncový stav blokuje další změny;
  - zákaznická historie: #14 „Stornována“, „1 kus“ (skloňováno); sklad Bright Crystal po stornu „skladem 13 kusů“ (13→12→13, jednorázový návrat);
  - 404: žádné `a button` (validní HTML), odkaz „← Zpět na katalog“;
  - **console errors: jen 2 – obě záměrné (409 duplicitní registrace, 401 špatné heslo); žádná JS chyba.**
- Screenshoty důkazů: `e2e-v101-01…05` (výchozí adresář Playwright MCP).

### Prostředí / známé rozdíly
- Lokální venv je **Python 3.14**, produkční image je **3.12** – testováno na 3.14, v image běží 3.12; CI běží na 3.12. Pro shodu prostředí spusť testy v docker image backendu.
- MySQL pro testy je izolovaná instance na 13306 (ne školská, ne produkční); po skončení byla zastavena. QA databáze `eshop_parfemy`, `qa_int`, `qa_conc*`, `qa_empty` jsou jen lokální.

## Zbývající omezení

- Downgrade starých revizí se nepoužívá. Pro návrat je nutná ověřená obnova.
- Přístupový údaj v sessionStorage zůstává vystaven případnému XSS.
- Bez zátěžových testů, reálné pošty, ověření vlastnictví adres a schválené retence fronty.
