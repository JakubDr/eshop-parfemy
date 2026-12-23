# VELORA 1.4.0 – lokální fáze 8D, nevydáno

Historický záznam 8D. Aktuální [plán 8F](RELEASE-V1.4.0.md) zahrnuje
0005, sdílené limity, vynucení Secure, údržbu a pozastavený CronJob.

Výchozí větev `feature/velora-customer-v1.4.0` na `c7f7ebc`. Produkční verze podle zadání zůstává 1.3.0. Verze balíčků se neměnila.

## Data a přístup

- Revize `0004_checkout` přidává `kosik_hosta` s primárním klíčem `otisk`, obsahem JSON (ID → počet) a indexovanou platností v UTC. Žádné kontakty ani ceny. Náhodná cookie `velora_host` má 7 dní od vytvoření. V DB je pouze její otisk.
- Nový nullable JSON `objednavka.nakup` uchovává kontakt, zvolené demo místo, příznak simulace, případné lhůty a u hosta otisk přístupu. Zásilka používá původní adresní sloupce. Starší objednávky mají NULL, údaje nedoplňujeme z dnešního profilu.
- Povinný FK na zákazníka a unikátní e-mail zůstávají. Pro každý nákup hosta vzniká samostatný neaktivní technický řádek zákazníka s náhodnou adresou v rezervované doméně guest.invalid, bez uživatele a bez hesla. Správa profilů i statistika zákazníků ho vynechají. Přihlášený zákazník vidí jen objednávky svého zákaznického ID.
- Cookie `velora_doklad` je odlišná pro každou objednávku. Cesta je omezena na konkrétní detail a jeho simulaci. Odvození z náhodného tajemství košíku a klíče požadavku umožní opakovat ztracenou odpověď. Server porovnává otisk a vynucuje hodinu od nákupu i po opakování požadavku. Znalost ID ani e-mailu nestačí. Po ztrátě cookies není samoobslužná obnova dostupná.
- Obě cookies jsou HttpOnly, SameSite Strict, bez Domain a při HTTPS rovněž Secure. Hostovské zápisy vyžadují hlavičku `X-Velora: 1`. UI používá společný původ s API. Do logů nepatří cookies, těla požadavků, přístupové ani autorizační hlavičky.

## API pod /api

| Operace | Význam |
| --- | --- |
| GET /guest/cart | Serverový přepočet včetně variant dopravy |
| POST /guest/cart/items | Přidání parfému, případně založení košíku |
| PATCH nebo DELETE /guest/cart/items/{pid} | Změna počtu nebo odebrání |
| POST /guest/merge | Vyžaduje JWT. Zamkne košíky, sečte počty a vyprázdní zdroj v jedné transakci. Při nedostatku zásob musí zákazník počet opravit před odesláním. |
| GET /shipping | Cena a dobírka z DB, navíc seznam `mista` a příznak `demo_platby` |
| POST /guest/orders nebo /orders | Původní vstup s `kontakt` (jmeno, prijmeni, email, telefon) a `misto_id`. Host musí uvést kontakt. Při vyzvednutí je nutný telefon. UI pošle místo adresy zákazníka adresu pobočky, server ji vždy převezme z vlastního číselníku. |
| GET /guest/orders/{oid} | Jen s odpovídajícím dokladem. Host nemá výpis historie. |
| POST /guest/orders/{oid}/simulation nebo /orders/{oid}/simulation | Vstup `vysledek` (uspech, zamitnuti, zruseni) a poslední `historie_id`. Autorizace dokladem nebo JWT vlastníka. |

Zásilkovna a Balíkovna používají fiktivní pobočky, Z-BOX a PPL Parcelbox boxy. Vazba na služby vychází z názvů v dumpu. Před přejmenováním dopravy aktualizovat mapování v `app/delivery.py`. PPL a DPD na adresu nepotřebují výběr místa. Hotovost je přípustná pouze u osobního odběru. Příplatek za dobírku neexistuje.

## Platba a sklad

Na lokálním API nastavte před startem `$env:DEMO_PAYMENTS='true'`. Po změně restartujte proces. Výchozí hodnota je false. Přepínač povolí simulátor jen novým objednávkám s kartou a po vypnutí zastaví i nové pokusy na rozpracovaných objednávkách. Historické platby zůstanou beze změny.

Checkout zamyká košík a produkty, přebírá ceny ze serveru a účtuje sklad jednou. Při opakování použije stejný idempotentní klíč. Simulace a storno zamykají nejprve objednávku a pak platbu. Starý pokus vrátí 409. Neúspěch zapíše odmítnutí a umožní nový pokus. Úspěch zapíše transakci s prefixem DEMO-, datum, stav platby a objednávky a historii. Následné storno vede k vrácené platbě. Přehled zaplacených částek zahrnuje i zaplacené simulace školního dema, vynechá nezaplacené a stornované objednávky. Není finančním výkazem.

Nové simulace mají 30 minut, ostatní nové platby kartou a převodem 24 hodin. Dobírku, osobní předání ani původní objednávky neexpirujeme. Po lhůtě je platba zablokována. Zásoby se uvolní až po spuštění kontroly nebo administrátorském stornu. Z adresáře backend se správně nastaveným izolovaným DB prostředím lze použít

```powershell
.\.venv\Scripts\python.exe -m app.cli_expire_orders
.\.venv\Scripts\python.exe -m app.cli_expire_orders --apply
```

První příkaz jen spočítá kandidáty. Druhý znovu ověří každý stav pod zámkem a použije stejnou transakci jako storno. Návrh pro budoucí provoz počítá s jedním řízeným během každých pět minut, bez překryvu, s kontrolou návratového kódu. Žádný plánovač nebyl zaveden.

## Migrace, návrat a obnova

1. Na samostatné místní kopii MySQL 8.4 se syntetickými daty ověřte host, port, jméno schématu, zálohu a možnost jejího načtení do dalšího prázdného schématu. Zastavte zápisy. V adresáři backend ověřte `python -m alembic current` → `0003_stock_history`. Již verzovanou DB znovu nestampujte.
2. Spusťte `python -m alembic upgrade 0004_checkout` a ověřte `current`, tabulku, index, nullable sloupec, původní řádky, součty, sklad a platby. Až potom použijte novou aplikaci.
3. DDL MySQL může skončit částečným zápisem. Při chybě zastavte pokusy, zaznamenejte revizi a skutečný stav objektů. Nepoužívejte slepý stamp, DROP ani opakované DDL. Ponechte porušenou kopii beze změny. Obnovte ověřenou zálohu do jiného čistého schématu a před přepnutím ověřte shodu a případné novější zápisy.
4. Po úspěšné migraci lze vrátit aplikaci 1.3.0 a ponechat 0004. Downgrade 0004 záměrně zastaví operaci před mazáním dat. Původní aplikace neumí zobrazit kontakt hosta, obsluhovat doklady ani respektovat časové limity a pravidla simulace. Před návratem uzavřete rozpracované simulace a pozastavte změny dotčených objednávek. Nespouštějte smíšený provoz verzí.

## Lokální ověření 23. 12. 2026

- MySQL 8.4.2 na 127.0.0.1:13306, vlastní náhodná auditní schémata. Porovnání před a po 0004 zachovalo všech 102 původních řádků ve 14 aplikačních tabulkách, včetně 12 objednávek a 12 plateb. Backend z c58d1c4 přečetl původní objednávku i novou zaplacenou simulaci hosta a provedl registraci, košík, nákup a výpis účtu na 0004.
- 24 integračních testů na MySQL, 17 kontrol validačních pravidel a OpenAPI bez databáze. SQLite sada byla vynechána podle zadání 8D. Build frontendu a typová kontrola QA prošly.
- Playwright 72/72. Pro opakování připravte přes `qa/scripts/prepare-qa-db.py --db qa_v140_e2e_<unikatni_pripona>` nové schéma bez resetu. Nastavte DB_HOST a QA_DB_HOST na 127.0.0.1, DB_PORT a QA_DB_PORT na 13306, DB_NAME a QA_DB_NAME na stejné čerstvé jméno. Použijte místní přístupy z prostředí. Spusťte API na 8027 s DEMO_PAYMENTS=true a Vite na 5197 s VITE_API_PROXY=http://127.0.0.1:8027. V qa nastavte QA_API_URL=http://127.0.0.1:8027 a QA_WEB_URL=http://127.0.0.1:5197 a spusťte `.\node_modules\.bin\playwright.cmd test --reporter=line`. Skripty 8C s pevnou DB ani dříve založené schéma 8C nejsou pro tento běh vhodné.
- Playwright MCP a ruční kontrola snímků v `artifacts/checkout-final-v1.4.0/` (Git je ignoruje). Desktop 1440 × 900, tablet 768 × 1024 a mobil 390 × 844. Bez vodorovného přetečení na kontrolovaných obrazovkách, konzole bez chyb. Mobilní kroky po úpravě měří shodně 78 px.
- Ve sdílené qa_v140 měl čtecí dotaz 15 objednávek, ID 1 až 15. To odpovídá 12 původním a třem dokumentovaným nákupům 8A/B. Test pevných počtů vyžaduje čistý dump. Údaj o jediné objednávce z 8C se nereprodukoval. Pro konkrétní příčinu tehdejšího výsledku chybí důkaz. Ve sdílené DB neproběhly zápisy ani obnova.

## Před případným nasazením

Limity hosta jsou 10 kusů na nákup, 5 pokusů o objednání a 60 nových košíků za 15 minut na IP v jednom procesu. Pro více replik je nutné řešit sdílené omezení a důvěryhodnou adresu klienta. Ověřit HTTPS a Secure za proxy, nevypisování citlivých hlaviček, retenční pravidla pro kontakty i expirované košíky a řízené spouštění expirace. Košíky po lhůtě nejsou dostupné, jejich fyzické čištění není automatizováno. Ověření bylo lokální, bez produkčního přístupu, skutečné platby a e-mailu.
