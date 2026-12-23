# VELORA 1.4.0 – předání 8E pro 8F

23. 12. 2026 · lokální větev `feature/velora-customer-v1.4.0` po `8d693dd`.
Implementace a lokální ověření jsou dokončené k `c37fa32`. Veřejná verze
i čísla balíčků zůstávají 1.3.0. Skutečné doručování je vypnuté.

## Hesla a přístup

Všechny operace používají POST pod `/api`. Citlivé údaje patří pouze do těla JSON.
Zůstává Argon2id a pravidlo 10 až 128 znaků včetně písmene a číslice.

| Cesta | Chování |
| --- | --- |
| `/auth/password` | Zákazník i správce mohou po ověření současného hesla zadat dvakrát nové heslo. Musí se lišit od současného. Cílem je výhradně přihlášený účet. |
| `/auth/forgot-password` | Pro platný formát adresy vrací vždy 202 se stejnou zprávou v daném režimu, také při omezení. Neznámá adresa ani účet správce nedostanou odkaz. Při aktivním režimu zpracuje prázdný cíl až pracovník fronty. |
| `/admin/customers/{zakaznik_id}/reset-password` | Vyžaduje správce, potvrzení a jeho heslo. Pod zámkem znovu kontroluje správce a aktivní účet i profil zákazníka. Do logu jde pokus s ID správce a profilu. Přijatou žádost eviduje fronta včetně ID správce, cíle a času. |
| `/auth/reset-password` | Ověří jednorázový údaj a shodu obou nových hesel. Zamyká nejprve účet a pak žádost. Souběžné použití skončí jedním úspěchem. Po změně následuje přihlášení uživatelem. |

Odkaz platí 30 minut od žádosti. Pracovník generuje 32 náhodných bajtů,
uloží pouze SHA-256 a odkaz sestaví z `PUBLIC_URL`. Fragment za `#` prohlížeč
neodesílá v HTTP požadavku. Aplikace jej před spuštěním routeru odstraní z adresy
přes `replaceState`. Zůstane v paměti formuláře. Po obnově stránky otevřete odkaz
znovu z e-mailu. Stránka používá `no-referrer`. Zakázat přepis a sledování
odkazů v poště, analytiku na obnově, záznam těl, cookies i autorizačních hlaviček.
Prověřit také proxy a hlášení výjimek. [Doporučení OWASP pro obnovu hesel](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

Změna hesla ruší všechny aktivní i čekající obnovy a díky původní vazbě JWT
na aktuální hash ukončí relace na všech replikách. Deaktivace rovněž zruší
žádosti. Již běžící požadavek či zprávu předanou poště nelze vzít zpět.
Přístupový JWT zůstává v sessionStorage a při XSS je ohrožený.

**Bez SMTP** správce nemá k dispozici odkaz ani náhradní heslo. Školní demo
nemá ověřený druhý kanál ani evidenci totožnosti. Veřejná žádost proto
vysvětlí omezení a administrátorská operace v režimu disabled skončí 409.
Pro případný osobní výdej by škola musela schválit kontrolu totožnosti a soukromé
předání jednorázového údaje přímo uživateli. Takový postup aplikace nezavádí.
Obnova zapomenutého hesla správce vyžaduje zvláštní provozní postup mimo správu zákazníků.

## Konfigurace a provoz pošty

Proměnné nastavujte v prostředí backendu a pracovníka, viz [vzor](../.env.example).
Kořenový soubor se do procesu nemusí přenést automaticky. Frontend k nim přístup nepotřebuje.

| Proměnná | Význam |
| --- | --- |
| `MAIL_MODE=disabled` | Výchozí režim. Nevytváří zprávy k pozdějšímu odeslání. |
| `MAIL_MODE=local` nebo `test` | Pouze paměť testovacího procesu. Například `PUBLIC_URL=http://127.0.0.1:5198`. [Popis zachycení](../emails/README.md). |
| `MAIL_MODE=smtp` | Budoucí provoz po schválení. Vyžaduje důvěryhodný HTTPS původ bez koncového lomítka v `PUBLIC_URL`, např. `https://velora.example.invalid`. |
| `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT` | Schválený odesílatel a server s TLS od začátku spojení, kontrolou certifikátu a portem standardně 465. STARTTLS není implementováno. |
| `SMTP_USER`, `SMTP_PASSWORD`, `JWT_SECRET_KEY` | Dodat bezpečným úložištěm mimo repozitář. Všechny repliky potřebují stejný trvalý klíč JWT, databázi, režim a synchronizované hodiny UTC. |

Registrace, přijetí objednávky zákazníka i hosta, úspěch simulace, odeslání,
storno včetně expirace, žádost o obnovu a změna hesla používají sedm párů
šablon. U objednávek rozhoduje uložený kontakt z nákupu. Staré objednávky bez
kontaktu nepřesměrováváme na aktuální profil. Odkaz hosta stále vyžaduje jeho
cookie v původním prohlížeči a platí jen hodinu. Názvy zboží a dopravců
se načtou při sestavení zprávy, ceny zůstávají z objednávky.

Do stejné transakce jako změna patří jen záznam v `email_udalost`. Unikátní
dvojice objednávka a druh brání duplicitám. Samostatný pracovník čte pouze
potvrzené události svého režimu přes `FOR UPDATE SKIP LOCKED`. Zprávu
sestaví po převzetí. Během SMTP nedrží zámek objednávky. Při chybě zkusí
doručení znovu za 1, 2, 4 a 8 minut. Po pádu procesu lze rozpracovaný pokus
převzít po 5 minutách, do celkového limitu pěti pokusů. Opakování obnovy
vystaví nový údaj se stejnou původní lhůtou. Při pádu mezi přijetím SMTP
a zápisem výsledku nelze zaručit jediné doručení. Message-ID zůstává stejné.

## Migrace

Pouze pro čerstvou izolovanou MySQL 8.4 na 127.0.0.1:13306 spusťte z kořene
`backend\.venv\Scripts\python.exe qa\scripts\verify-security-db.py`.
Skript potřebuje místní Git objekt `c58d1c4` a lokální QA instanci podle 8D.
Vytvoří vlastní náhodné schéma, načte školní demo bez změny zdrojového SQL,
připraví 0003 a syntetický účet. Porovná původní řádky po obou upgradech.
Schéma ponechá pro kontroly. Na verzované DB nepoužívejte nový stamp.

- `0003_stock_history → 0004_checkout → 0005_security` na MySQL 8.4.2
  zachovalo 103 řádků včetně 12 objednávek, 12 plateb a jednoho testovacího účtu.
  Po 0004 mají původní objednávky NULL v novém sloupci.
- 0005 přidává `limit_pozadavku` a `email_udalost`. Záznam obnovy je přímo
  ve frontě, bez další kopie tajného údaje. Backend 1.3.0 přihlásil účet
  i po migraci, 8E přijal původní relaci a oba přečetly stejnou cenu a počet
  položek původní objednávky. Po těchto kontrolách skončil rozšířený skript
  chybou při úklidu archivu na Windows. Po opravě se samostatně ověřil import
  a úklid dočasné kopie. Celá migrace se kvůli této změně znovu nespouštěla.
- Před budoucí změnou ověřit zálohu a obnovu, zastavit zápisy a pracovníky.
  Při částečném DDL použít [postup obnovy 8D](CHECKOUT-V1.4.0.md#migrace-návrat-a-obnova).
  Nespouštět smíšený provoz verzí. Starší aplikace neumí zrušit čekající odkazy,
  před návratem na 8E proto prověřit a zneplatnit dřívější žádosti.

## Ověření

- V backendu `python -m pytest -q` bez TEST_MYSQL_URL prošlo 241 testů,
  25 přeskočeno. S `TEST_MYSQL_URL=mysql+pymysql://root@127.0.0.1:13306/<nové_auditní_schéma>`
  prošlo všech 25 testů `python -m pytest -m integration`. Souběžné relace
  prověřily převzetí zprávy, použití odkazu i sdílený limit. Testy pošty používají
  jen syntetické adresy a paměťovou schránku. Výpadek byl simulovaný.
- Ve frontendu prošel `npm.cmd run build`, v qa `.\node_modules\.bin\tsc.cmd --noEmit`.
  V produkčním dist nebyly nalezeny šablony ani lokální náhled.
- Pro Playwright postupujte podle [8D](CHECKOUT-V1.4.0.md#lokální-ověření-23-12-2026)
  s novou QA DB, `MAIL_MODE=test`, `DEMO_PAYMENTS=true` a `PUBLIC_URL` stejnou jako
  QA_WEB_URL. Použity lokální porty API 8028 a Vite 5198. Prošlo 76 scénářů.
  Změna hesla i opětovné přihlášení proběhly přes UI. Dokončení obnovy ověřily API testy,
  v prohlížeči byl použit pouze neplatný vzor fragmentu bez skutečného odkazu.
- Playwright MCP, vizuální kontrola 1440 × 900 a 390 × 844. Osm snímků v
  `artifacts/security-v1.4.0/` mimo Git. Přetečení 0 px, konzole při kontrole bez chyb.

## Předání pro 8F

Pro vydání dema s vypnutou poštou potvrdit rozsah a popsat nedostupnost
obnovy bez doručování. Před vydáním sjednotit čísla verze na 1.4.0, ověřit
finální sestavení a vyžádat schválení vydání. Provozní body pro zapnutí
pošty a budoucí nasazení jsou uvedené níže.

1. Zachovat disabled do schválení SMTP, adresátů, ochrany proti zneužití adres
   a testu doručitelnosti. Registrace ani nákup neověřují vlastnictví e-mailu.
   Schválit také provozní postup při ztrátě přístupu správce.
2. Pro budoucí SMTP dodat pracovníkovi soubory HTML a TXT v adresáři `emails`
   vedle `backend` (u současného obrazu v `/emails`). Dnešní obraz je neobsahuje.
   Po schválení naplánovat z backendu `python -m app.mail` například každou minutu,
   nejvýše 100 pokusů za běh. Monitorovat stáří fronty a vyčerpané pokusy.
   Pracovník ani plánovač nebyly nasazeny.
3. Prověřit důvěryhodnou proxy, HTTPS, protokoly a sdílení klíče.
   Limity v 15minutovém okně jsou 100 přihlášení na IP, 5 změn na účet,
   20 veřejných žádostí na IP a 3 na adresu, 20 dokončení na IP,
   5 pokusů na správce a 2 žádosti správce na cílový zákaznický účet.
   U hosta je sdílený limit 60 založených košíků a 5 nákupů na IP.
   Neúspěšné zápisy hosta po rollbacku počítá pouze místní limit 8D.
4. Stanovit retenci a čištění prošlých čítačů, žádostí, auditu, fronty a kontaktů
   hostů. Automatické čištění není implementované. Na reálných dvou replikách
   ani přes skutečnou poštu se netestovalo. Vydání, změna verze a nasazení
   potřebují samostatné schválení.
