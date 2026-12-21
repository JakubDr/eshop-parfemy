# REPORT – VELORA v1.1.0 (redesign + podpora obrázků + korektura + komfort + ověření + dokumentace)

- **Datum**: 2026-12-21 (session 06:42–~10:10 středoevropského času stroje)
- **Větev**: `feature/velora-v1.1.0` (z `main` @ `1904e51`) – **pouze lokálně**, žádný push/merge/deploy
- **Verze**: `frontend/package.json` + `backend/app/main.py` = **1.1.0**
- **Stav**: připraveno k review člověkem; nasazení výslovně **neprovedeno** (čeká na schválení)
- **Aktualizace**: 2026-12-21 večer – přidána FAZE 4B (znovuověření bez mocku na
  skutečném backendu + MySQL, zákaznické texty, mobilní UX) – viz oddíl 9 níže

## 1) Co bylo cílem
Profesionální redesign frontendu na prémiovou parfumerii **VELORA** bez změny
funkcí, API i obchodní logiky; systém vizualizací produktů + připravenost na
skutečné fotografie; kompletní česká korektura; uživ. komfort a přístupnost;
strojové ověření + screenshoty; aktualizace dokumentace a OpenCode Skills.
Priorita: funkčnost > redesign > responzivní katalog/detail > obrázky >
korektura > testy + screenshoty > dokumentace > O projektu > Skills.

## 2) Co bylo uděláno
### A) Redesign (nejvyšší priorita) – IMPLEMENTED + z velké části VERIFIED
- Paleta VELORA (tmavá základna #0D0D0F/#17171A, teplé scény #F1EBE3,
  zlato #C9A66B/#E6CB98, text #F5F1EA/#B7B0A6), serifové nadpisy z čistě lokálních
  písem (Didot → Georgia → Times, žádný CDN) + bezpatkové tělo (system-ui), vše
  vlastní CSS, žádný framework, žádná nová závislost, žádné externí požadavky.
- Nová hlavička (monogramové logo, navigace, plné vyhledávání přes URL,
  mobilní menu), patička, skip-link, diskrétní pruh „školní demo – fiktivní zboží,
  žádné skutečné platby“.
- Katalog: kampaňový hero (Dior Sauvage; fallback na první produkt; skrytí při
  filtrech/page>1), skeletony při načítání, chipy aktivních filtrů, filtry +
  stránkování čtené z URL → sdílené odkazy a hledání z hlavičky jsou jedno.
- Karty na světlé „scéně“, detail se souvisejícími vůněmi, badge zásoby
  se skloňováním. Odstraněn badge API/DB z hlavičky (`ApiStatusBadge.tsx` smazán).
### B) Obrázky – IMPLEMENTED (fotky NOT VERIFIED – žádné k dispozici)
- `productVisuals.ts`: 8 distinctních tvarů flakonu × 7 palet, stabilní mapování
  podle `parfem_id` (karty se liší tvarem, ne jen písmenem).
- `FlaconScene.tsx` (SVG), `ProductImage.tsx` (`import.meta.glob` + záloha SVG).
- Připravenost na fotografie bez změny kódu: `src/assets/products/<id>-<znacka>-<nazev>.webp`;
  seznam očekávaných souborů `docs/PRODUCT_IMAGES.md`, pravidla `README.md` ve složce.
### C) Korektura – VERIFIED
- Veškerý nový text česky na vykání; skloňování počtů přes `cz.ts`
  („0 parfémů ve výběru“, „skladem 18 kusů“); enuma přes `URCENI_LABEL`.
- Uhlazeny formulace (hlavička katalogu, nadpis sekce „Poznámky na závěr“, text u Značek) a anglický nadpis „Checkout“ nahrazen „Dokončení nákupu“; cesta `/checkout` se nemění.
### D) Komfort/přístupnost – VERIFIED
- `:focus-visible` 2 px gold; skip-link jako první fokus; `prefers-reduced-motion`
  respektován (animace i přechody ~0 ms); touch cíle ≥ 44 px při `pointer: coarse`
  (tlačítka karet, chipy, qty, stránkování, nav-toggle).
### E) O projektu + Značky – VERIFIED (místy, přes mock)
- `/projekt`: školní zadání, ER model, 9 původních entit, vysvětlení mezilehlé
  tabulky `polozka_objednavky` (zmrazená cena), oddělení školního jádra od
  nadstavby (5 tabulek přes Alembic), architektura, technologie, GitHub,
  transparentní poznámka o AI + fiktivnosti dat.
- `/znacky`: 8 karet značek (Playwright VERIFIED).
### F) Ověření + screenshoty – VERIFIED (viz tabulka níže)
### G) Dokumentace + Skills – IMPLEMENTED
- `CHANGELOG.md` (sekce 1.1.0), `docs/PROJECT_STATUS.md` (stav k 1.1.0 + historie),
  `docs/HANDOVER.md` (FAZE 4 + rozhodnutí), `docs/ROADMAP.md` (1.1.0 hotovo,
  fotky přesunuty do 1.2.0), `docs/PRODUCT_IMAGES.md`, `docs/WORK_PROGRESS.md`,
  `.opencode/skills/{velora-dev,velora-verify,velora-product-images}`.

## 3) Výsledky ověření (Playwright + mock API, `vite preview` na 4173)
| Kontrola | Stav |
|---|---|
| `npm run build` (tsc + vite) | ✅ VERIFIED – 0 chyb, 70 modulů |
| `pytest -q` (backend unit, SQLite) | ✅ VERIFIED – 118 passed, 13 skipped |
| `pytest -m integration` | ⚠️ NOT VERIFIED – chybí `TEST_MYSQL_URL` (Docker/MySQL neběží) |
| Horizontální přetečení na 5 rozlišeních | ✅ VERIFIED – 0 px na 360/390/768/1366/1920 |
| Mřížka katalogu | ✅ VERIFIED – 1/1/3/4 sloupce podle rozlišení |
| Mobilní menu (390) | ✅ VERIFIED – toggle 44×44, 6 odkazů, otevření/zavření |
| Hero kampaň + skrytí při filtrech | ✅ VERIFIED – „Síla soumraku“ jen u Dior Sauvage, jinak název vůně; `.hero` pryč při `?q`/`?znacka` |
| Chipy filtrů z URL + reset | ✅ VERIFIED – „Hledané: …“, „Značka: Dior“ |
| Prázdný stav katalogu | ✅ VERIFIED – hláška + hint, skloňování |
| Překryv tlačítka „Do košíku“ (regrese P0) | ✅ VERIFIED – střed tlačítka = BUTTON (desktop + mobil) |
| Kontrast WCAG AA | ✅ VERIFIED – 11,4–18,7:1 |
| Focus / skip-link / reduced-motion | ✅ VERIFIED |
| Touch cíle při `pointer: coarse` | ✅ VERIFIED – tlačítko karty 44 px |
| Koloběh nákupem (UI, synteticky) | ✅ VERIFIED – přihlášení → košík → checkout → potvrzení |
| Administrace přechody stavů | ✅ VERIFIED – 4 řádky, „→ Odeslána / → Stornována“ |
| Stránky Značky / O projektu / 404 | ✅ VERIFIED – vykresleny, 0 chyb konzole |
| Stránkování „další →“ + skrytí hero na page 2 | ✅ VERIFIED – `?page=2`, 8 karet |
| Hledání z hlavičky (Enter) | ✅ VERIFIED – `/?q=chanel`, chip, 3 karty |
| Odkaz Značky → katalog podle značky | ✅ VERIFIED – `/?znacka=1`, 3 karty |
| Tvarová distinctnost flakonů | ✅ VERIFIED – 8 různých těl napříč 20 produkty |
| Foto-pipeline (dočasný testovací soubor) | ✅ VERIFIED – `<img>` se načte (hero/karta/detail), 19 produktů zůstalo na SVG; testovací soubor smazán |
| Mobilní checkout 390 | ✅ VERIFIED – přetečení 0 |
| Mobilní stránky 390×844 (Značky, O projektu, Přihlášení, Registrace, prázdný Košík, prázdné Objednávky, 404) | ✅ VERIFIED – přetečení 0 u všech 7 (screenshoty 31–37) |
| Hostovský tok „Do košíku“ | ✅ VERIFIED – host → `/prihlaseni`, po přihlášení návrat na `/produkt/1`, přídavek + badge souhlasí (screenshot 38) |
| Hero fallback bez Diora | ✅ VERIFIED – titulek nese název skutečné vůně (žádný cizí produkt netváří Dior), přetečení 0 (screenshot 39) |
| Dokumentační synchronizace napříč dokumenty | ✅ VERIFIED – README/CHANGELOG/STATUS/CONTEXT/github/checklist/deployment sladěny na 1.1.0 |
| Čisté ověření na čerstvé stránce (clean console) | ✅ VERIFIED – 0 chyb, 0 externích požadavků; „crash" byl artefakt mocku (`Object.assign` na pole), ne aplikace |
| Fix hostovské hlavičky na mobilu | ✅ VERIFIED – pod 480 px skryta tlačítka, v menu odkazy pro hosta; host přetečení 0 na 360/390/480 (screenshot 40–41), menu obsahuje přihlášení+registraci; přihlášený přetečení 0, menu obsahuje Moje objednávky; desktop host tlačítka ponechána |
| Vložení skutečné fotografie | ⚠️ NOT VERIFIED – žádné fotky nejsou (postup v docs) |
| Nasazení v1.1.0 | ⛔ NEPROVEDENO – vyžaduje souhlas člověka |

Screenshoty důkazu: `artifacts/velora-v1.1.0/` (41 souborů; lokální, **nekommitují se**).
Poznámka: model pro čtení obrázků v této session není k dispozici → ověřování
probíhá DOM/CSS měřením; screenshoty slouží jako důkaz pro člověka.

## 4) Jak si review prohlédnout
```powershell
cd frontend
cmd /c "npm run build"
cmd /c "npm run preview"     # http://localhost:4173
# prohlédni katalog, detail, /znacky, /projekt, mobilní menu (DevTools 390 px)
```
Bez backendu se katalog nenabere – pro rychlé prohlížení použij skill
`velora-verify` (mock API přes Playwright).

## 5) Commity na větvi (všech 16, zatím jen lokálně)
- `7e28ec2` – `feat(frontend): redesign VELORA – prémiová vizuální identita a podpora obrázků` (19 souborů, +1788/−571)
- `2c32f7e` – `chore(release): verze 1.1.0 + dokumentace redesignu VELORA a OpenCode Skills`
- `cb16a82` – `fix(frontend): oprava textu na stránce Značky (vůně, jejichž)`
- `c760e7c` – `docs: doplnit výsledky hlubšího ověření (stránkování, hledání, distinctnost tvarů, foto-pipeline)`
- `7071919` – `fix(frontend): typografie výhradně lokálními pismy (bez Google Fonts)`
- `be276a8` – `fix(frontend): anglický nadpis Checkout nahrazen česky Dokončení nákupu`
- `9c854cc` – `docs: korektura Etapy C + záznam o nápravě diakritiky dokumentů`
- `354474b` – `docs: synchronizace dokumentace na verzi 1.1.0 (README, CONTEXT, github, checklist, deployment)`
- `6dd8cc0` – `fix(frontend): titulek hero kampaně vyhrazen Dioru, fallback produkt má vlastní název`
- `8e84299` – `fix(frontend): hostovská hlavička na mobilu nepretečuje – přihlášení/registrace do hamburger menu`
- `838057d` – `docs: záznam o mobilní screenshotové řadě, hostovském toku a hero fallbacku`
- `8fdbfe9` – `docs: záznam o čistém ověření na čerstvé stránce a fixu hostovské hlavičky`
- `4e80bb6` – `fix(backend): zákazník dostane srozumitelnou a zdvořilou hlášku chyby`
- `aaabca4` – `fix(frontend): technické elementy chybových textů nahrazeny spisovnou češtinou`
- `f4da7f0` – `feat(frontend): sbalitelné mobilní filtry, náhledy zboží a compactní hero`
- `docs:` – `docs: záznam o FAZE 4B – znovuověření na skutečném backendu + MySQL`

## 6) Rizika a dluhy
- **Mock ≠ produkce** – VYŘEŠENO v FAZI 4B: UI nyní ověřeno proti skutečnému
  backendu + MySQL (bez mocku); nálezy „NaN Kč“ z mock session se neobjevily.
  Zbývá ověření po nasazení na produkci (viz bod 7.2).
- **Fotografie**: bez licencí nelze publikovat cizí fotky; systém jen připraven.
- **Schéma/dluhy** beze změny: downgrade chain 0002/0003, alembic drift,
  P2 z auditu FAZE 1 – viz `docs/ROADMAP.md`.
- **Verze tagu pro nasazení** (`k8s`) zatím sedí na 1.0.1 – při release sladit.

## 7) Co člověk musí rozhodnout / udělat
1. **Review + merge** `feature/velora-v1.1.0` → `main`, push, release v1.1.0, nasazení (vše jen po schválení).
2. Po nasazení ověřit produkci (E2E desktop + mobil, `/api/health`).
3. Rozhodnout o **fotografiích** (licence, pipeline, `parfem_foto` revize) – fáze 1.2.0.
4. Případné další fáze podle `docs/ROADMAP.md` (administrace, analytics, ER diagram).

## 8) Co jsem záměrně nedělal
Žádný push/merge/tag/deploy; žádný zásah do `docs/original/`, schématu, migrací,
produkce, školské infrastruktury nebo cizích aplikací; žádné tajné hodnoty v
kódu/logách; žádné screenshoty v Gitu; žádná nová závislost; žádná změna API
nebo obchodní logiky.

## 9) FAZE 4B – znovuověření na skutečném backendu + MySQL (2026-12-21 večer)

Bez mock API – portabilní MySQL 8.4.2 (port 13306), reálný uvicorn (8001),
vite dev server (5173), DB `qa_v110` (školní dump + Alembic `head` + syntetické
účty). Screenshoty: `artifacts/review-v1.1.0/` (22 souborů, nekommitují se).

### Co se ověřilo (verifikace bez mocku)
| Kontrola | Stav |
|---|---|
| `pytest -q` (unit) | ✅ VERIFIED – 118 passed, 13 skipped (po přepisu hlášek) |
| `pytest -m integration` (MySQL 8.4.2, `qa_int`) | ✅ VERIFIED – 13 passed |
| API↔DB parity (24 kontrol – registrace, košík, objednávka, idempotency, admin detaily, ledger, storno, množství, 404) | ✅ VERIFIED – 24/24 PASS |
| DB invarianty (11 kontrol – ledger exactly-once, `celkem = zboží + doprava` u všech 15 objednávek, admin seznam vs DB, košík vs UI) | ✅ VERIFIED – 11/11 PASS |
| E2E katalog (1920): hledání, řazení (shoda UI↔API), filtry, stránkování, chipy, prázdný stav | ✅ VERIFIED – 0 chyb konzole |
| E2E registrace/login: per-field validace, duplicitní e-mail, špatné heslo, přepínač hesla, logout | ✅ VERIFIED – konzole jen záměrné 409/401 |
| E2E nákupní koloběh: košík s náhledy, změna množství, odebrání, objednávka #15 s dopravou, potvrzení, historie | ✅ VERIFIED – UI 13 149 Kč = 13 060 + 89 = API = DB |
| E2E administrace: seznam (15 řádků), detail #1 školní (5 189/109 Kč, bez NaN), detail #14 koncový stav, UI storno #15 + timeline + ledger | ✅ VERIFIED – ledger čistá změna 0, `vraceni` 2× |
| Mobil 390×844: sbalitelné filtry (`aria-expanded`), hamburger menu + zavření po kliku, hledání přes filtry, košík, dokončení nákupu, O projektu | ✅ VERIFIED – přetečení 0 všude |
| Tablet 768×1024: 3 sloupce, filtry rozbalené, toggle skryté | ✅ VERIFIED – přetečení 0 |

### Klíčové nálezy
1. **„NaN Kč / špatné součty“ NEBYLY reálná chyba** – na skutečném backendu +
   MySQL se nálezy ze screenshotů 10/13/14 z minulé mock session neobjevily.
   Backend počítá `celkova_cena = zboží + doprava` správně (změřeno na 15
   objednávek včetně školních). Příčinou byl mock-harness, ne aplikace.
2. **Reálný UX dluh v textech** – syrové `detail` z backendu, interní pojmy
   (idempotency klíč, backend, API), anglický žargon „checkout“ – vše přepsáno
   (3 commity výše). Chování API se nemění, testová assertování zachována.
3. **Mobilní UX** – sbalitelné filtry, náhledy zboží, compactní hero (viz
   commit `f4da7f0`).
