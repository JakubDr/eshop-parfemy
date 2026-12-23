# VELORA 1.4.0 – plán řízeného přechodu z 1.3.0

**Připravováno 23. 12. 2026.** Plán nic nenasazuje. [Výsledky místní zkoušky](TESTING-V1.4.0.md)
a [kontrolní seznam](release-checklist.md) oddělují vydání od provozního rozhodnutí.
Skutečný stav clusteru, oprávnění, konfigurace Ingressu a použitelnost školní zálohy jsou neověřené.

## 1. Před vydáním

- Vyžadovat úspěšné CI na cílovém commitu včetně MySQL, Pythonu 3.12 a obou
  produkčních obrazů. Zkontrolovat vrstvy a výsledné soubory bez výpisu hodnot.
  Backend se staví z kořene, frontend z `frontend/`. Zkontrolovat sedm párů
  HTML a TXT v `/emails`, uživatele bez práv roota a start s read-only kořenem.
  Frontend potřebuje zapisovatelný `/etc/nginx/conf.d` pro šablonu a dočasné svazky.
- Nad izolovaným sestavením ověřit konfiguraci Nginxu po dosazení hostu a portu.
  Pro `/`, `/index.html`, `/ucet` a API očekávat `Cache-Control: no-store`.
  Aktuální `/assets/index-*.js` a CSS mají `public, max-age=31536000, immutable`.
  Neexistující asset musí vrátit 404. Prověřit přechod ve staré kartě i čistém
  profilu. Dříve uložené HTML může ještě vyžadovat obnovení bez mezipaměti.
- Po schválení vydání ověřit publikované digesty. Samostatně připravit změnu
  školního overlaye, který zatím ukazuje na 1.3.0. Zahrnout
  [záplatu backendu](../k8s/jobs/backend-1.4.0.patch.yaml) až s novým obrazem.
  [Expiraci](../k8s/jobs/expire-orders-cronjob.yaml) ponechat pozastavenou.
  Nespouštět hromadně celý overlay ani původní Job s automatickými pokusy.

## 2. Kontroly před odstávkou

1. Po schválení okna potvrdit vlastníka změny, cíl `student-cluster/hodiny`,
   host, DB, revizi `0003_stock_history`, zálohovací úlohu, oba PVC, kapacitu,
   oprávnění a plán návratu. Zaznamenat stávající obrazy, digesty, počty replik
   a nastavení bez tajných hodnot. Historické [revize](deployment.md) ověřit znovu.
   Prověřit dostupnost oprávněného správce bez změny účtů.
2. Na obou replikách vyžadovat tutéž DB, UTC, trvalý `JWT_SECRET_KEY` ze Secretu,
   `SECURE_COOKIES=true`, `MAIL_MODE=disabled` a shodný přepínač `DEMO_PAYMENTS`.
   Návrh ponechává simulace vypnuté. Pro schválenou ukázku nastavit `true`
   současně na obou replikách. Neexistuje napojení na platební bránu.
   Žádné SMTP údaje ani pracovník. V režimu HTTPS chybějící klíč zabrání startu.
3. Potvrdit HTTPS a přesný CORS origin. Ingress musí přepsat nedůvěryhodné
   klientské hlavičky. Omezit přístup k frontendové proxy na ověřený vstup
   a k API na frontend. Podle skutečné cesty nakonfigurovat Uvicorn
   `FORWARDED_ALLOW_IPS` pouze pro ověřené proxy, nikdy `*`. Zásady sítě
   ověřit i při přidělení nových adres podům. Pokud API vidí pouze proxy,
   uživatelé sdílejí limit. Ověřit dvě různé adresy a stejný čítač napříč
   replikami na izolované kopii. Nesmí se zaznamenávat těla, parametry URL,
   cookies, Authorization ani X-Admin-Search. Globální protokoly ověřuje správce školy.

## 3. Záloha a migrace bez souběhu verzí

1. Uzavřít veřejný provoz včetně přímých cest k API. Nechat doběhnout požadavky,
   zastavit zapisující úlohy a všechny instance staré aplikace. Ověřit nulové zápisy.
   Po celou dobu zachovat databázi, PVC a existující zálohovací CronJob.
2. Z chráněného klienta s přístupem mimo příkazovou řádku vytvořit čerstvý
   konzistentní dump bez souběžného DDL. Příklad pro shell s binárním přesměrováním
   a předem připraveným soukromým adresářem na chráněném úložišti.

   ```sh
   umask 077
   mysqldump --login-path=velora-source --single-transaction --routines --triggers --events --no-tablespaces --set-gtid-purged=OFF eshop_parfemy > before-140.sql
   sha256sum before-140.sql > before-140.sha256
   sha256sum -c before-140.sha256
   mysql --login-path=velora-restore velora_restore_140 < before-140.sql
   ```

   Po každém kroku požadovat úspěšný návratový kód. Cíl obnovy je jiné, prázdné
   a soukromé schéma na oddělené MySQL 8.4 se stejnou kolací. Před importem
   ověřit cíl a absenci přepnutí na zdroj. Noční dump s `--databases` obsahuje
   vlastní výběr schématu. Obnovovat jej jen na oddělené instanci. Produkční
   kopie zůstávají ve schváleném prostředí školy, mimo vývojový počítač.
3. Porovnat revizi, přesné počty všech tabulek, vazby bez sirotků, hodnoty
   objednávek a plateb, sklad, historii a indexy se zdrojem. Připravit
   jednoúčelový Job z ověřeného obrazu 1.4.0 se stejnou konfigurací, bez retry
   (`backoffLimit: 0`, `restartPolicy: Never`), bez automatického stampu.
   Příkazy z `/app` spouštět jednotlivě až po kontrole předchozího kroku.

   | Příkaz | Podmínka pokračování |
   | --- | --- |
   | `python -m alembic current` | Přesně 0003, žádné objekty z částečného upgradu |
   | `python -m alembic upgrade 0004_checkout` | current 0004, kosik_hosta s indexem platnosti, nullable JSON objednavka.nakup u původních objednávek NULL |
   | `python -m alembic upgrade 0005_security` | current 0005, limit_pozadavku a email_udalost s indexy a unikátními klíči |
   | `python -m alembic check` | Žádné nové operace, zachované původní řádky, součty, FK a indexy |

   Při neshodě ihned zastavit. Čísla z lokálního vzorku nejsou cílové počty školy.

## 4. Start a převzetí

1. Při uzavřeném vstupu spustit jen backend 1.4.0. Obě repliky musí projít
   `/api/live`, `/api/health` s DB a `/openapi.json` s verzí 1.4.0. Ověřit
   katalog, detail, shodu klíče bez výpisu a odmítnutí anonymní administrace.
2. Spustit oba frontendové pody 1.4.0. Zkontrolovat HTTPS, přesměrování,
   aktuální JS, cache, mobil i desktop, nedostupnost obnovy a stav simulace.
   Na izolované kopii ověřit i cookies Secure, HttpOnly, SameSite Strict,
   nákup a zrušení relací. Žádné pokusné platby ani produkční testovací účty.
3. V novém backendu nejprve `python -m app.cli_expire_orders`. Prověřit počet
   kandidátů. Po schválení aktivovat jediný CronJob stejného digestu pro
   `--apply`. Každých 5 minut, bez překryvu, hlídat selhání, poslední úspěch
   a zpoždění. Komponenta `migrate` používá cestu k DB mimo Service backendu.
   Zkontrolovat NetworkPolicy i přístup k Secretu. Při vypnutí simulace zůstává
   původní lhůta platná. Dobírka, hotovost a staré objednávky bez lhůty se vynechají.
4. Až po převzetí zpřístupnit web a sledovat chyby, latence, 429, objednávky,
   sklad a frontu. Zaznamenat digesty, revize, kontroly a čas přepnutí.

## 5. Zastavení a návrat

- Při selhání DDL zachovat odstávku a poškozenou kopii. Zapsat aktuální
  revizi a skutečné objekty. Žádné slepé opakování, stamp, DROP ani downgrade.
  Před přepnutím na ověřenou obnovenou kopii 0003 potvrdit shodu a nulové
  novější zápisy. Při pochybnostech zůstat v odstávce.
- Při chybě aplikace uzavřít vstup, pozastavit expiraci, vyčkat na běžící Job,
  zastavit obě vrstvy 1.4.0, zazálohovat aktuální stav. Po nových zápisech
  neobnovovat starý dump přes živá data. Upřednostnit opravu vpřed.
  Návrat obou obrazů a konfigurace včetně sond na ověřenou 1.3.0 při ponechání
  0005 připustit až po vypořádání rezervací, hostů, simulací a žádostí o obnovu.
  Starší aplikace tyto případy neobslouží. Zamezit jejich změnám, frontu
  ponechat zastavenou a před návratem na 1.4.0 zneplatnit staré žádosti.
  Ověřeno pouze přihlášení a čtení původní objednávky na rozšířeném schématu.
  Před otevřením opět ověřit obě služby. Verze nikdy nestřídat v provozu.

## 6. Údržba a retence

`python -m app.cli_maintenance` vypisuje pouze počty. Volba `--apply` po kontrole
cíle a počtů odstraní prošlé čítače a košíky hostů a u prošlých žádostí zruší
opakování a odstraní otisk. Používá již platné lhůty 15 minut, 7 dní a 30 minut.
Návrh pro demo je jeden řízený běh denně mimo zálohu, nejdříve bez zápisu.
Při větším objemu vyhodnotit dobu zámků před spuštěním. Není naplánován.

Před čištěním fronty musí provozovatel schválit retenční dobu zvlášť pro
doručené, zrušené a vyčerpané události a audit správce. Navrhujeme nejprve
agregovat počty podle stáří a stavu, vyloučit aktivní pokusy a zachovat ochranu
proti duplicitám podle objednávky a druhu. Do rozhodnutí se žádné řádky fronty
nemažou. Údržba se nedotýká objednávek, jejich kontaktů, plateb, skladu,
historie ani profilů včetně technických profilů hostů.
