# VELORA – předání fáze 8B pro 8C

Větev `feature/velora-customer-v1.4.0`, základ `main` na `c58d1c4`.
Převzato po sedmi commitech k `0cd8f3a`. Verze zůstává 1.3.0.
Změny jsou pouze místní, bez migrace a bez vydání.

## Stav po kontrole 23. 12. 2026

- `15fbf03` přidává zákaznický PATCH /api/auth/me. Vyžaduje všechna tři
  pole `jmeno`, `prijmeni`, `telefon` (prázdný nebo null telefon odstraní).
  Další pole odmítá. Identitu určuje současné přihlášení. Přihlášení,
  vydávání tokenů a oprávnění administrace se neměnila.
- `0e0cdb6` zamyká košík i položky při nákupu. Opraveny návraty mezi kroky,
  součty v rozhraní a texty prototypů. Adresa pochází z poslední vlastní
  objednávky. Ruční zadání má přednost, poznámka se nepřenáší.
  Objednávky uchovávají tehdejší adresu a ceny. Jméno a telefon se čtou
  z aktuálního zákazníka. Historické kopie těchto polí v modelu nejsou.
- `6075af5` opravuje všech šest párů šablon. Náhled dosazuje údaje jednou,
  escapuje HTML a připouští jen konkrétní lokální odkazy. Obnova je neaktivní.
  Žádná pošta se neposílá.

## Ověření 8B

- 79 cílených testů přes python -m pytest (profil, objednávky, košík,
  autentizace, validace a shoda cest API). Na MySQL 8.4.2 v místní
  `qa_v140` prošly tři čtecí integrační kontroly tabulek, vazeb a součtů.
  Pevné počty z čistého dumpu zde neplatí. Testy vytvářející schéma se nespouštěly.
- Playwright MCP v 1440 × 900 a 390 × 844 přes Vite 5173 se směrováním API
  na dočasný FastAPI 8018. Po restartu bylo nutné založit druhý syntetický
  účet. Objednávka č. 15 vznikla jednou, souběžné klíče vrátily 201 a 409,
  opakování vítězného klíče 200. Zboží 1 790 Kč a doprava 109 Kč daly
  1 899 Kč. Ověřeno uložení profilu, chyby, dobírka, návrat, opakovaný
  nákup a upravitelná adresa v Polsku. Po simulované 409 zůstaly údaje
  i košík dostupné. Žádné neočekávané chyby konzole.
- npm.cmd run build prošel. V sestaveném JS chybějí obě DEV trasy i unikátní
  texty prototypů. Náhled na 5174 vykreslil 6 HTML a 6 textových verzí
  bez chybějících hodnot. Zkušební skript v poznámce zůstal textem.
  Skutečné poštovní klienty jsme netestovali.
- Lokální snímky v `artifacts/customer-final-v1.4.0/` ignoruje Git.
  `8a.png` shrnuje původních 20 snímků, `sheet.png` a `sheet-mail.png` kontrolu 8B.

## Rozhodnutí pro 8C

| Funkce | Připravenost a potřebné změny databáze |
| --- | --- |
| Nákup bez registrace | Zákazník může existovat bez účtu, ale košík vyžaduje uživatele a e-mail zákazníka je unikátní. Pro trvalý hostovský košík v MySQL a oddělené kontakty objednávky navrhnout migraci. Samotné vytvoření zákazníka účet nevyžaduje. Nákup se nesmí přiřadit k účtu jen podle e-mailu. |
| Simulovaná platba | DEV prototyp. Pro jednoduchou změnu existujícího stavu platby není migrace nutná. Evidence jednotlivých pokusů a jejich jedinečných klíčů by vyžadovala nové úložiště. |
| Výdejní místa | DEV prototyp. Pro uchování identifikátoru místa a jeho adresy u objednávky je třeba migrace. Vlastní číselník je volitelný. |
| Změna hesla | Po ověření starého hesla stačí existující hash a kontrola platnosti relací. Bez migrace. |
| Obnova hesla | Pro jednorázové žádosti v MySQL přidat migrací otisk, expiraci a využití žádosti. Při jiném důvěryhodném úložišti nebo vazbě na aktuální hash s atomickou změnou není nová tabulka nutná. |
| Odesílání pošty | Samotný renderer a odesílač migraci nepotřebují. Trvalá fronta v MySQL s opakováním a ochranou proti duplicitám ano. Odkazy musí sestavovat server z povoleného základu. |

Pro 8C doporučujeme nejprve automatizovat souběžný nákup na izolované
MySQL a průchod nákupem v prohlížeči. Před rozšířením objednávek rozhodnout,
které kontaktní údaje mají zůstat neměnné a jak bude ověřeno vlastnictví hosta.

---

Následující část je historický záznam 8A. Její seznam otevřených úkolů
a výsledky testů platily před změnami 8B.

# HANDOFF – fáze 8A (zákaznická fronta VELORA)

Větev: `feature/velora-customer-v1.4.0`. Tento soubor předává stav práce
bez předchozí konverzace. Popisuje, co je hotové a ověřeno, kudy se dá
pokračovat a jak si ověření zopakovat.

## 1) Co fáze 8A přináší

- **Zákaznická fronta česky na vykání**: registrace, přihlášení, odhlášení,
  košík navázaný na účet, čtyřkrokový checkout, potvrzení objednávky,
  Můj účet, historie objednávek, detail objednávky se stavovým vývojem.
- **Opakovaný nákup**: na detailu objednávky je tlačítko
  „Přidat zboží znovu do košíku“ – košík se znovu naplní původními položkami.
- **Sdílená validace** (backend i frontend používají stejná pravidla):
  PSČ (5 číslic, volitelná mezera – `12345` i `123 45`), telefon, jméno,
  příjmení, adresa. Chyby jsou česky a po jednotlivých polích.
- **Počty se skloňují** (`frontend/src/cz.ts` – `cetnost`): „1 kus“,
  „2 kusy“, „3 kusy“, „5 kusů“ – košík, checkout i historie.
- **6 HTML šablon e-mailů + textové alternativy** (`emails/`):
  přijetí objednávky, odeslání objednávky, potvrzení registrace,
  potvrzení demonstrační platby, storno objednávky, obnova hesla.
  Žádné SMTP napojení – šablony jsou podkladem pro pozdější odesílač.
- **Lokální náhled šablon** (`emails/index.html`): 6 náhledů v iframe,
  přepínač šířky 600/390 px, přepínač „nebezpečné“ poznámky pro ověření
  escapingu.
- **Demo prototypy** (`/demo/platba`, `/demo/vydajna`) jsou výhradně
  místní návrhy: **jsou podmíněné `import.meta.env.DEV`**, ve produkčním
  buildu se do chunku nedostanou (ověřeno na `dist/`). Žádný zápis do
  databáze nedělají – ani objednávky, ani platby, ani zásoby.

## 2) Commity na větvi (pořadí od nejstaršího)

| hash | význam |
| --- | --- |
| `0408d0b` | `wip(customer)` – zachování rozpracovaného stavu fáze 8A |
| `b172293` | `fix(customer)` – překlep `DemoVydajna`, demo prototypy jen pro DEV |
| `ceadc83` | `test(customer)` – unit testy sdílené validace PSČ, telefonu, jména, adresy |
| `9b99c3f` | `feat(emails)` – 6 šablon + textové alternativy + lokální náhled |
| `3e2465c` | `fix(emails)` – náhled šablon sedí i v úzkém mobilním okně |
| `abc748a` | `docs` – HANDOFF-V1.4.0 s popisem fáze 8A a výsledky ověření |

Nic z toho nebylo pushnuto, slito ani nasazeno – **push, PR, merge, tag i
nasazení vyžaduje výslovné schválení člověkem** (`AGENTS.md`).

## 3) Ověřeno (důkazy)

### Automatika
- Backend unit (`cd backend; .venv\Scripts\python.exe -m pytest -q`):
  **222 passed, 15 skipped** (SQLite).
- Backend integrace na MySQL (`TEST_MYSQL_URL` na `qa_v140`):
  **15 passed** – audit + souběžné storno + skladové pohyby.
- Frontend (`cd frontend; npm.cmd run build`): **prochází** (tsc + vite),
  85 modulů, `dist` JS 413,72 kB. V `dist` nejsou řetězce `demo/platba`,
  `demo/vydajna` ani `DemoVydajna` – ověřeno rešerší v `dist/`.
- Nové unit testy validace: `backend/tests/test_validation_faze8a.py`
  (16 testů – PSČ, telefon, jméno, adresa + napojení na `RegisterRequest`
  a `OrderCreateRequest`).

### UI (Playwright MCP, 1440×900 a 390×844)
Ověřeno na běžícím backendu (`127.0.0.1:8001`) a frontendu (`localhost:5173`):

- registrace nové zákaznice → přihlášení → košík (položky vydrží po reloadu),
- přidání a odebrání položky, badge v navigaci („Košík 2 kusy v košíku“),
- čtyřkrokový checkout: záporné testování PSČ (`1234`) hlásí
  „PSČ pro CZ musí mít přesně 5 číslic (např. 12345 nebo 123 45).“
  a stránka zůstává na kroku 2; `123 45` s mezerou je přijato,
- objednávka **#13** (desktop) a **#14** (mobil): potvrzení, stav `nova`,
  platba `cekajici`, historie `NULL → nova`, košík se vyprázdnil,
  souhlas položky + doprava + celkem (3 680 + 69 = 3 749 Kč),
- Můj účet (profil + poslední objednávky), historie objednávek,
  opakovaný nákup z detailu objednávky (badge „Košík 2“),
- demo `/demo/platba` + `/demo/vydajna` – obě mají poctivý banner,
  neshánějí kartové údaje a nikam neukládají,
- náhled e-mailů: 6/6 šablon načteno, všechny tokeny mají hodnotu,
  každý e-mail má jediné `<h1>`, „nebezpečná“ poznámka je escapovaná,
  přepínač šířky funguje, na mobilním rozlišení stránka nepřetéká,
- **chyby v konzole: 0** (při zákaznickém koloběhu),
- **horizontální přetečení: 0 px** na všech zákaznických stránkách
  v 1440×900 i 390×844,
- screenshoty: `artifacts/customer-v1.4.0/` (katalog, košík, checkout kroky
  2 a 4 + validace, potvrzení objednávky, Můj účet, náhled e-mailů,
  demo stránky – desktop i mobil). Složka je v `.gitignore`.

### DB (izolovaná lokální MySQL `qa_v140`, port 13306)
Zápis proběhl **jen skrz API aplikace** (žádný ruční zásah do dat):
`objednavka` #13 a #14, `polozka_objednavky` (2 položky, 2 kusy),
`platba` (`dobirka`, 3 749 Kč, `cekajici`, bez datumu a transakce),
`historie_objednavky` (`NULL → nova`), košík po odeslání prázdný.
Poznámka: testovací účet `faze8a.terka@example.cz` – **heslo záměrně není
v repozitáři ani v dokumentaci** (`AGENTS.md`: tajné hodnoty nikam neukládat).

## 4) Důležité soubory

- `frontend/src/validation.ts` + `backend/app/validation.py` – sdílená
  pravidla. `frontend/src/api.ts` – `chybyZAdresy`/`preloz422` překládají
  odpovědi se statusem 422 česky po jednotlivých polích.
- `frontend/src/pages/CheckoutPage.tsx` – čtyřkrokový wizard (1 Košík,
  2 Dodací údaje, 3 Doprava a platba, 4 Rekapitulace).
- `frontend/src/pages/OrderDetailPage.tsx` – potvrzení + detail +
  „Přidat zboží znovu do košíku“ + stavový vývoj.
- `frontend/src/pages/AccountPage.tsx` – Můj účet (profil, poslední
  objednávky, odhlášení).
- `frontend/src/App.tsx` – routy; demo routy uvnitř `import.meta.env.DEV`.
- `frontend/src/tokenStore.ts` – token je **jen v paměti + `sessionStorage`**
  (žádný `localStorage`, žádný cookie → CSRF). Pozor: zavřením karty token
  zmizí, což je záměr.
- `frontend/src/cz.ts` – skloňování počtů a překlad enum.
- `emails/` – šablony + `index.html` náhled + `README.md` pravidla.
- `docs/HANDOVER.md` – obecné předání projektu (spouštění, pasti).

## 5) Pasti, které už byly zaplaceny

- **`browser_navigate` v Playwright MCP občas smaže `sessionStorage`**
  (nové kontextové okno) → zdánlivé odhlášení. Ověřování proto chodit
  aplikací **kliknutím na odkazy**, ne přímou navigací.
- **První `button.btn--sm` v DOM je „Odhlásit“** v hlavičce. Cílení na
  „Do košíku“ musí být konkrétní (`button.btn--gold.btn--sm`).
- **`http.server` kešuje** – po úpravě `emails/index.html` znovu načíst
  s `?v=…` nebo tvrdě, jinak se náhled chová jako stará verze.
- **`pytest.exe` přímo nefunguje** – `ModuleNotFoundError: No module named
  'app'`; vždy `.venv\Scripts\python.exe -m pytest` z adresáře `backend`.
- **PowerShell 5.1**: stderr z `git`/`npm` vypadá jako chyba; `npm.cmd`;
  `git --no-pager`; ve stringech nepoužívat `"$var:"`.
- **`{{ tokeny }}` uvnitř HTML komentáře** by v náhledu matly detektor
  chybějících tokenů – v šablonách je proto popsáno slovem „placeholdery“.

## 6) Otevřené úkoly (pro příští fázi)

1. **Odesílání e-mailů** – šablony jsou hotové, chybí odesílač (žádné SMTP
   napojení). Napojit na frontu nebo worker, escapovat Jinjou (`autoescape`),
   vyřešit odhlášení z odběru. Do produkčního prostředí **nesahat**.
2. **Flow „zapomenuté heslo“** – šablona `obnova-hesla.html` existuje,
   ale aplikace žádný endpoint ani stránku nemá. Tokeny se zatím
   netvoří (což je správně – nic falešného se nesmí generovat).
   Návrh: endpoint + jednorázový token s expirací, česky chyby po polích.
3. **Výdejní místa** – `/demo/vydajna` je jen prototyp. Reálná podpora
   potřebuje schéma (`vydajeni_misto_id` + tabulka míst) → **migrace přes
   Alembic revizi**, indexy nemazat. Nyní záměrně mimo rozsah.
4. **E2E test zákaznické fronty** – ověření zatím běží jen ručně přes
   Playwright MCP. Doporučeno přidat Playwright smoke test do CI
   (registrace → nákup → potvrzení → opakovaný nákup), jinak se regres
   chytá pozdě.
5. **Detaily UI** – název produktu v mobilním košíku je textový odkaz
   27 px vysoko (ostatní akční prvky mají ≥44 px). Lze zvýšit trefnou plochu.
   Na mobilu je pro „Můj účet“ nutné nejdřív otevřít menu – to je běžné,
   ale lze zvážit zkratku přímo v liště.
6. **Profil** – Můj účet zatím neumí měnit jméno, příjmení, telefon ani
   e-mail (stránka to říká poctivě). Pokud se má měnit, potřebuje to API +
   validaci + potvrzovací e-mail.
7. **Verze** – `pyproject.toml` i `package.json` zatím nemají 1.4.0.
   Nasazení a obrazy neměnit, dokud člověk neschválí release.

## 7) Jak si ověření zopakovat

```powershell
# MySQL (izolovaná instance): 127.0.0.1:13306, schema qa_v140
# Backend:
cd backend
.venv\Scripts\python.exe -m uvicorn app.main:app --port 8001
# Frontend:
cd frontend
npm.cmd run dev
# Náhled e-mailů:
backend\.venv\Scripts\python.exe -m http.server 5174 --directory emails
# Testy:
cd backend
.venv\Scripts\python.exe -m pytest -q
$env:TEST_MYSQL_URL = 'mysql+pymysql://root@127.0.0.1:13306/qa_v140'
.venv\Scripts\python.exe -m pytest -m integration -q
cd ..\frontend
npm.cmd run build
```

## 8) Co se nesmí (opakování z `AGENTS.md`)

`docs/original/` je nezměnitelné zadání. Produkční databázi, školskou
infrastrukturu ani cizí aplikace se neshánějí a nesaňují. Migrace jen přes
Alembic revize, indexy v databázi nemazat. Tajné hodnoty nikam neukládat.
Žádné plošné refaktory nad rámec úkolu, žádné nové závislosti bez dohody.
Push, PR, merge, tag i nasazení jen po výslovném schválení člověkem.
