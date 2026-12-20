# Analýza kvality – FAZE 1 (read-only audit)
**Projekt:** e-shop s parfémy (`eshop-parfemy`, verze v1.0.0 nasazena na školním clusteru)
**Datum:** 2026-12-20 · **Režim:** výhradně read-only audit – žádné změny zdrojového kódu, žádný commit/push, žádný zásah do nasazení, Ceph ani infrastruktury školy.
**Důležité:** Produkční databáze se nikdy nepoužila k testům. Všechny zkoušky proběhly na **izolované lokální MySQL 8.4.2** (jen 127.0.0.1, vlastní datový adresář v dočasné složce) s **syntetickými daty**. Školní podklady v `docs/original/` zůstaly beze změny (SHA-256 ověřeny). Tajné hodnoty (`.env`, kubeconfig) jsem nečetal ani nevypisoval.

---

## 1. Executive summary

Stav po verzi 1.0.0 je **celkově solidní**: backend je disciplinovaný (transakce, zámky při checkoutu, idempotence, audit historie, ledger), testovací základna je hutná (118 unit + 12 integračních testů, pokrytí 92 %), CI na GitHubu je zelený (ověřeno přes API), nasazení na školním clusteru je funkční a ověřené.

**Nejzávažnější zjištění (P0):**
1. **Tlačítko „Do košíku“ na kartě produktu je myší prakticky nedosažitelné** – překrývá ho neviditelný odkaz celé karty. Živě potvrzeno Playwrightem.
2. Odkaz „dokumentace API“ v patičce vede na `/docs`, který frontend neproxuje → **in-app 404**.
3. Dokumentace `db/README.md` obsahuje **nebezpečný příkaz `alembic stamp head`** – po něm se migrace přeskočí a aplikace je rozbitá.
4. Pět dokumentů tvrdí „nic není nasazeno“, což je **po nasazení nepravda** (matoucí pro posudky).

**Nejrizikovější technická zjištění (P1):** rozbitý `downgrade` na MySQL 8.4 (chyba 1553), posun indexů mezi modelem a DB (`alembic check` FAIL), chybějící zámek při administrátorské změně stavu (možné dvojité navýšení zásoby), nepravdivé claims dokumentace o admin API, chybné skloňování a syrové enuma v českém textu UI, chybějící rate limiting, PII (e-maily) v logech.

**Doporučení:** uvolnit **v1.0.1** (hotfix textů + 2 UI defektů + náprava dokumentace, ~0,5 dne), pak **v1.1.0** (robustnost backendu + k8s + UX, 3–5 dní), pak **v1.2.0** (funkce slíbené dokumentací, 1–2 týdny) a volitelně **v2.0.0** (obrazovky, plná administrace, reporting). Vše po schválení – tato fáze nic implementovat nezačala.

---

## 2. Prostředí a nástroje (dočasné, nic z nich nebylo committed)

| Pomůcka | Účel | Stav po auditu |
|---|---|---|
| MySQL 8.4.2 ZIP (winx64) rozbalený v `…\AppData\Local\Temp\opencode\mysql84` | izolovaná testovací DB (port 13306, bind jen 127.0.0.1, root bez hesla – lokální instance) | server zastaven, datový adresář i stažený archiv lze smazat |
| `pytest-cov` doinstaloovaný do lokálního `backend\.venv` | změření pokrytí | zůstal jen v lokálním venv (v `requirements-dev.txt` není – doporučení P2); soubor `.coverage` ze zkoušek byl smazán |
| `uvicorn` (porty 8001, 8010) + `vite` (5173) + Playwright MCP | živé browser testy proti izolované DB | vše zastaveno, prohlížeč zavřený |
| `gh` CLI (GitHub API) | ověření běhů CI a releasu | read-only dotazy |
| `kubectl` (read-only, školní kubeconfig) | inventarizace nasazení (předchozí fáze) | letos nic nasazeno/nezměněno |

Pracovní strom repozitáře zůstal čistý (`git status` prázdný – ověřeno po úklidu).

---

## 3. Přehled implementovaných funkcí (vše ověřeno kódem + testy + browserem)

| Oblast | Stav | Důkaz |
|---|---|---|
| Katalog: filtry (hledání, značka, kategorie, cena), 5 řazení, stránkování | IMPLEMENTED | `products.py:66–116`; unit testy; browser |
| Detail produktu, slovníky značek/kategorií/dopravy | IMPLEMENTED | `ProductDetailPage.tsx`, `meta.py`; browser |
| Účty: registrace/login, Argon2id (19 MiB/2/1), JWT, role z DB (ne z tokenu), deaktivace okamžitě platná | IMPLEMENTED | `security.py:27,85–98`; testy `test_auth.py` |
| Trvalý košík (DB-backed, MySQL) | IMPLEMENTED | `cart.py`; browser |
| Transakční checkout: zámek `FOR UPDATE` (MySQL), idempotence přes UNIQUE klíč, zmrazení ceny položky, ledger skladu, audit historie, platba `cekajici` | IMPLEMENTED | `orders.py:166–320`; souběžnostní test 10/10 PASS |
| Historie a detail objednávek zákazníka (cizí objednávka → 404) | IMPLEMENTED | `orders.py:355–371`; testy; browser |
| Administrace objednávek + stavový stroj + storno (návrat zásob, ledger `vraceni`, zrušení platby, audit) | IMPLEMENTED | `admin.py:132–219`; API test + browser UI |
| CLI prvního admina | IMPLEMENTED (bez testů) | `cli_create_admin.py` |
| Zdravotní sonda `/api/health` (DB `SELECT 1` + čas) | IMPLEMENTED | `health.py`; browser badge |
| Alembic řetězec 0001→0002→0003 | IMPLEMENTED (downgrade vadný – viz 4.3) | `alembic/versions/` |
| Docker + CI (4 jobey) + release na GHCR + k8s manifests (upstream + školní overlay) + backup CronJob | IMPLEMENTED | ci.yml, release.yml, `k8s/`, `deploy/student-cluster/`; CI zelené (ověřeno přes GitHub API) |

---

## 4. Výsledky kontrol s důkazy

### 4.1 Unit testy + pokrytí – **VERIFIED (PASS)**
- `pytest -q --cov=app` → **118 passed, 12 skipped** (integration marker), exit 0; pokrytí **92 %**.
- `app/cli_create_admin.py` má **0 %** pokrytí (CLI se nikdy netestoval).
- Dokumentace jinde uvádí „108 passed“ – **zastaralé** (viz P1-8).

### 4.2 Školní dump na čisté MySQL 8.4.2 – **VERIFIED (PASS)**
- Import `db/initdb/01-eshop_parfemy.sql` (hash identický se školním souborem) do čisté instance: **0 chyb**.
- 9 tabulek; počty řádků: zákazník 10, značka 8, kategorie 6, dopravce 4, způsob dopravy 6, parfém 20, objednávka 12, položka 24, platba 12.
- 27 CHECK omezení + FK + indexy + `utf8mb4_0900_ai_ci` potvrzeny přes `information_schema`.
- Integrační testy (`pytest -m integration`, `TEST_MYSQL_URL` na izolované DB): **12 passed**.

### 4.3 Alembic – **smíšené: upgrade PASS, check FAIL, downgrade FAIL**
- `stamp 0001_baseline` + `upgrade head` → `0003_stock_history`, 15 tabulek; backfill `cena_dopravy` z `zpusob_dopravy`: **0 nekonzistentních řádků**. **PASS**.
- `alembic check` (drift model ↔ DB): **FAILED** – DB obsahuje 9 indexů, které modely nedefinují (dump `idx_objednavka_zakaznik`, `idx_objednavka_doprava`, `idx_parfem_znacka`, `idx_parfem_kategorie`, `idx_polozka_objednavky_objednavka`, `idx_polozka_objednavky_parfem`, `idx_zpusob_dopravy_dopravce` + migrace 0003 `ix_skladovy_pohyb_parfem_vytvoreno`, `ix_historie_objednavky_objednavka_cas`). Příští `--autogenerate` by je navrhl **smazat**. → P1-3.
- `downgrade 0001_baseline`: **FAILED** na MySQL 8.4 – chyba `1553 Cannot drop index 'ix_historie_objednavky_objednavka_cas': needed in a foreign key constraint` (revize 0003 snaží smazat index dříve než tabulku, MySQL index potřebuje pro FK). DB zůstala nepoškozená na head. → P1-2.
- Bootstrap z **prázdné** DB samotnými migracemi: **FAILED** (`1824 Failed to open the referenced table 'zakaznik'`) – revize 0001 je záměrně no-op. Schéma vzniká výhradně dump + stamp + upgrade; je to **designová vlastnost** (zdokumentovaná v `alembic/env.py` a `docs/migrations.md`), ne chyba – ale `db/README.md:39` obsahuje **chybný návod `stamp head`** (P0-3).

### 4.4 Souběžnost a invarianty (vlastní skript, 10 kontrol, DB `qa_conc` = klon školních dat + migrace) – **10/10 PASS**
| Kontrola | Výsledek |
|---|---|
| 2 zákazníci × checkout posledního 1 kusu (barrier, současný start) | **1× 201 + 1× 409**, přesně jeden odpis (ledger `prodej` −1, sklad 0) |
| 3× současný POST se **stejným idempotency klíčem** | **1× 201 + 2× 200, tentýž id objednávky** (žádný duplikát) |
| Storno přes admin API | sklad +1, ledger `vraceni` +1, platba `cekajici → odmitnuta`, audit `nova → stornovana` |
| Ledger invarianta `skladem = původní + SUM(změny)` pro všech 20 produktů | platí |
| RBAC: zákazník na admin endpoint | 403 |
| Cizí objednávka vlastníkovi | 404 (nezrazuje existenci) |
| Registrace, košíkové limity (409 při skladu), validace UUID klíče (422) | PASS |

Poznámka ke ctivosti: v **prvním** běhu mého (chybně napsaného) skriptu se objevily 2× 500 na `/api/orders` (`PolozkaKosiku … has been deleted`). Ve třech čistých opakovaných bězích se stejné souběhové vzory **neobjevily ani jednou**. Přisazuji vlastním paralelním zásahům skriptu do tabulek košíku přímo v DB; **prokazatelně to chyba aplikace není**, ale doporučuji přidat MySQL test souběhu operací s košíkem (P2).

### 4.5 Plány dotazů + analytické VIEW – **VERIFIED**
`EXPLAIN ANALYZE` na izolované DB (data školního dumpu):
- katalog s filtry + řazením cenou: covering index scan na `kategorie`, nested loop přes `idx_parfem_kategorie`, filesort na `cena` (index na `cena` v dumpu není – při 20 produktech subms, u větších dat doporučením P3), celkem < 0,1 ms.
- admin přehled objednávek: temporární agregace + filesort podle PK; < 0,2 ms.
- ledger produktu: využívá `ix_skladovy_pohyb_parfem_vytvoreno`.
- Vytvořeny a ověřeny 3 zálohové VIEW (neaplikováno do repozitáře – jen návrh): `v_objednavky_detail` (objednávka + zákazník + doprava + platba + součet kusů), `v_denni_trzby`, `v_sklad_overeni` (sklad vs. ledger). Vhodné jako základ administrátorského reportingu ve fázi 1.2.

### 4.6 Záloha/obnova drill – **VERIFIED (PASS)**
- `mysqldump --single-transaction` → 30 625 B; gzip → 6 487 B; rozbaleno → **byte identické** se vstupem (stejná cesta jako CronJob).
- Obnova do nové DB: **0 rozdílů v počtech řádků** (15 tabulek), 0 osiřelých FK, obnovená DB funkční pro dotazy aplikace.
- `CHECKSUM TABLE` se liší jen u tabulek s AUTO_INCREMENT (counter se v dumpu nedačí do checksumu) – **nejde o datovou odchylku**; ověřeno počty i MD5 nad klíči.
- Mezera: obnova je **ruční postup** (3 kroky v `docs/deployment.md:209–216`), žádný skript; retention jen 7× denně **uvnitř clusteru** (P2).

### 4.7 Živě browser testy (Playwright, rozlišení 1280 / 768 / 375) – **PASS + nalezené defekty**
Prošel kompletní zákaznický i administrátorský koloběh proti izolované DB:
- **PASS:** načtení katalogu, filtr hledáním, stránkování, detail produktu, přidání do košíku z detailu, košík (součty z backendu), checkout formulář, **vytvoření objednávky #13 UI → DB konzistentní (2 719 Kč = 2 650 + 69)**, storno jako admin přes UI → DB (sklad 5, ledger +1, platba odmitnuta, historie), role v headeru (zákazník vs. admin), diakritika a formátování Kč správné, fokus po 6× Tab viditelný (outline), mobil 375 px **bez horizontálního překrytí**, tablet OK, **console prohlížeče 0 chyb/0 varování**.
- **FAIL (defekty UI – detail v sekci 7):** překryté tlačítko „Do košíku“ (Playwright hlásí „intercepts pointer events“), `/docs` → 404, „1 parfémů ve výběru“, „1 kusů v košíku“, syrová enuma `damska/panska` na kartách i ve filtru kategorií, řádek „Učení“ (má být „Určení“), „Kategorie aktivní: ano“ (syrový DB flag), viditelný technický komentář k obrázku, „~2 d“, „Komentář (volitelné)“, developer jargón (Klíč objednávky/uuid, idempotency klíč, „uživatel #2“, „zakazník #12“), zastaralá chybová věta „Požadavek byl zrušen novším hledáním“ leakující do sekce Doprava (jevil se jen v dev – StrictMode ×2 efekt; v production buildu opakování není – odhad).

### 4.8 Kubernetes, CI/CD, dokumentace (audit + ověření) – **vybrané VERIFIED**
- **CI na GitHubu zeleně – VERIFIED přes API:** poslední CI na `main` SUCCESS (2026-12-20 12:40 UTC), `Publish Images (GHCR)` na tagu `v1.0.0` SUCCESS, release `v1.0.0` publikován. Původní „jen dokumentace tvrdí“ tím posíleno na přímé ověření.
- Manifesty: readiness/liveness/startup správně navázány na `/api/health` a `/healthz`; securityContext non-root + read-only FS + drop ALL u backendu/frontendu; NetworkPolicy v školním overlayi řeší konflikt `/api` odstraněním cesty z ingressu (konzistentní).
- Mezery k8s: **žádný PodDisruptionBudget**, žádné `topologySpreadConstraints` (2 repliky mohou ležet na jednom uzlu), limit MySQL `1 Gi` (na hranici), záloha **jen in-cluster** (retention 7), obnova ruční, `revisionHistoryLimit`/grace explicitně nezadány.
- Overlay `deploy/student-cluster/base/` obsahuje školní nodeAffinity **natvrdo ve „snapshotu“** místo patche (hrozí ztráta při překopírování `k8s/`) – drift proti pravidlu vlastní dokumentace.
- `docs/original/` – 4 školní soubory přítomny, SHA-256 shodné s tabulkou → **archiv nedotčen VERIFIED**.
- `dist/` **není** v Gitu (tvrzení subauditu bylo mylné, ověřeno `git ls-files`).

### 4.9 Uživatelská hlášení – všechna přezkoumána
Viz samostatná sekce 6 níže (každé VERIFIED).

---

## 5. Co se ověřit nedalo (NOT VERIFIED)

| Téma | Proč |
|---|---|
| Skutečné chování k3s/Ceph/NGINX ingressu (drain uzlu, OOM u MySQL, zaseknutý CSI) | tento audit neměl přístup ke clusteru – jen čtení souborů; dopady jsou **odhad** |
| Zopakování abort-leaku chybové věty v **produkčním** buildu | production build jsem nestavěl ani nenasazoval; dev-only artefakt (odhad) |
| Chování `color-mix()` ve starších prohlížečích | bez testu na starším browseru |
| Velikosti obrazů na GHCR (pull) | obrazy jsem nestahoval |
| Přítomnost monitoring stacku školy (Prometheus apod.) | žádný přístup do cizích namespace; NetworkPolicy by scrape backendu blokovala |
| Kritéria školního posudku / požadavky na odevzdávací dokumentaci | zadání školy neznám detailně |
| Skutečná zelenost starších běhů CI (před 2026-12-20) | ověřeny jen poslední běžné běhy |

---

## 6. Uživatelské hlášené nedostatky – ověření

| Hlášení | Ověření | Kde |
|---|---|---|
| „Učení“ místo „Určení“ | **VERIFIED** (kód + browser) | `ProductDetailPage.tsx:182` |
| `panska`/`damska` místo „Pánská“/“Dámská“ | **VERIFIED** – syrová enuma se vypisují na 4 místech | `ProductCard.tsx:42`, `FilterBar.tsx:81`, `ProductDetailPage.tsx:92,183` |
| Špatné skloňování počtu parfémů | **VERIFIED** – browser: „1 parfémů ve výběru“; totéž „1 kusů v košíku“ (header), „1 objednávek“ (admin) | `CatalogPage.tsx:77`, `Header.tsx:41`, `AdminOrdersPage.tsx:61` |
| Nepřirozený text o naslepo dosazených vzorcích | **VERIFIED** – „žádné nasleposazené vzorky“ | `CatalogPage.tsx:75` |
| Zbytečný technický komentář k obrázkům produktů | **VERIFIED** – „* Obrázek je důstojná ilustrační náhrada — databáze zatím neobsahuje tabulku s produktovými fotografiemi.“ | `ProductDetailPage.tsx:191–194` |
| Chybějící označení školního dema | **VERIFIED** – žádný banner/ribbon nowhere (grep + browser); jediná zmínka až na checkoutu | `CheckoutPage.tsx:181–184` |

---

## 7. Katalog nedostatků podle priority

Odhady pracnosti jsou hrubé (hodiny/dny pro jednoho vývojáře včetně testů). „Přínos“ vyjadřuje hodnotu pro obhajobu/ kvalitu.

### P0 – fatální/nebezpečné (opravit co nejdříve)
| ID | Nález | Soubory | Ověření | Pracnost | Přínos |
|---|---|---|---|---|---|
| P0-1 | Tlačítko „Do košíku“ na kartě překrývá neviditelný odkaz `.card__link` (inset:0, z-index:1) – myší klik naviguje na detail místo přidání | `styles.css:268–269`, `ProductCard.tsx:54–62` | VERIFIED (Playwright „intercepts pointer events“) | 0,5 h (CSS `z-index`/`position` na řádku s tlačítkem) | odstranit nejjasnější uživatelský defekt |
| P0-2 | Footer odkaz „dokumentace API“ → `/docs` → in-app 404 (frontend neproxuje `/docs`) | `App.tsx:36`, `nginx/default.conf.template:29–41` | VERIFIED v dev; produkční chování odhadováno ze šablony | 0,25 h (odkaz na skutečnou adresu backendu nebo odstranit) | důvěryhodnost UI |
| P0-3 | Dokumentace `db/README.md:39` doporučuje `alembic stamp head` – **rozbije baseline** (správně je `stamp 0001_baseline`, viz `docs/migrations.md:29`) | `db/README.md:39` | VERIFIED (rozpor s funkčním postupem + ověřeno chováním) | 0,25 h | zabránit rozbití instalace někým podle dokumentace |
| P0-4 | Zastaralé stavové texty „nic není nasazeno / repozitář prázdný“ – po nasazení nepravda | `README.md:7–10,154–164`, `docs/architecture.md:18`, `docs/kubernetes-plan.md:4–7`, `docs/implementation-plan.md:52–54`, `docs/github.md:3–5` | VERIFIED (proti `docs/deployment.md` + GitHub API) | 1–2 h | pravdivost dokumentace pro posudky |

### P1 – vysoká priorita (cyklus uvolnění 1.0.1–1.1.0)
| ID | Nález | Soubory | Ověření | Pracnost | Přínos |
|---|---|---|---|---|---|
| P1-1 | Administrátorská změna stavu/storno **bez zámku** (`db.get` bez `FOR UPDATE`) → dva současné PATCH mohou projít kontrolou přechodu ⇒ **dvojité navýšení zásoby** | `admin.py:144–173` (srv. `orders.py:189–190`) | odhad z kódu (SQLite testy race neumí; vlastní test potvrzuje bezpečnost jen u checkoutu) | 4 h + MySQL test | integrita dat – „našel jsem a opravil race condition“ |
| P1-2 | `downgrade` z head **failuje** na MySQL 8.4 (chyba 1553 – index potřebný pro FK mazán před tabulkkou) – revize 0003 | `alembic/versions/0003_stock_history.py` (downgrade) | VERIFIED (chybový text + DB zůstala na head) | 1–2 h (přehodit pořadí: drop tabulky dříve) + test | funkční rollback – slib dokumentace |
| P1-3 | Drift model ↔ DB: 9 indexů v DB chybí v modelech ⇒ `--autogenerate` by je navrhl smazat | `models.py` (žádné `Index`); `alembic check` | VERIFIED (výstup `alembic check` FAIL) | 2 h (`Index(...)` v `__table_args__` + `naming_convention`) | ochrana proti náhodnému DROP INDEX |
| P1-4 | Dokumentace slibuje **admin katalog + správu zákazníků**; realita = jen objednávky (3 routy) | `README.md:24`, `docs/architecture.md:92` vs `admin.py:53,119,132` | VERIFIED (absence rout + grep) | 16–24 h implementace / 0,5 h oprava textu | splnit slib nebo přiznat rozsah |
| P1-5 | Claim `PATCH /api/orders/{id}/status` pro zákazníka neexistuje (reálně jen admin) | `docs/architecture.md:91` | VERIFIED (grep rout) | 0,5 h docs (nebo 4 h implementace „zrušit objednávku vlastník“) | korektnost API docs |
| P1-6 | Claim PUT `/api/cart*` – reálně PATCH | `docs/architecture.md:88` | VERIFIED | 0,5 h docs | korektnost |
| P1-7 | Komentář „pokryto alespoň integračními testy“ u souběhů neplatí (žádný concurrency test v repozitáři) | `orders.py:11–13` vs `test_mysql_integration.py` | VERIFIED (absence testu) | 4 h – MySQL test dvou checkoutů + storn (můj skript je hotový šablonový základ) | podložit claim testem |
| P1-8 | Počty testů v docs („108 passed“) vs realita 118 unit + 12 integration | `README.md:71`, `docs/release-checklist.md:9`, `docs/github.md:32`, `docs/implementation-plan.md:39` | VERIFIED (pytest sběr + mé běhy) | 0,5 h | důvěryhodnost čísel |
| P1-9 | Očekávaný health JSON v checklistu je špatně (`{"status":"ok","database":true}` vs realita `db_check_ms`) | `docs/release-checklist.md:57` vs `schemas.py:27–30` | VERIFIED (browser + kód) | 0,25 h | správný ověřovací postup |
| P1-10 | `db/README.md:20` prohozené počty (6 dopravců/4 způsoby vs realita 4/6) | `db/README.md:20` | VERIFIED (dotaz na DB) | 0,25 h | drobnost, ale viditelná |
| P1-11 | Chybí **PodDisruptionBudget** + `topologySpreadConstraints` (2 repliky mohou ležet na jednom uzlu; drain hrozí výpadkem) | `k8s/`, `deploy/student-cluster/` | VERIFIED (absence manifests) | 3–4 h + rollout okno | odolnost nasazení |
| P1-12 | Limit MySQL `1 Gi` je na hranici (requests 512 Mi) | `k8s/db-statefulset.yaml:82–88` | odhad (bez clusterového zatížení) | 0,5 h + rollout | předejít OOMKill |
| P1-13 | CI nemá kontrolu `kubectl kustomize` – rozbité manifesty odhalí až `apply` | `.github/workflows/ci.yml` | VERIFIED (absence jobu) | 2 h | shift-left |
| P1-14 | **Český text UI**: syrová enuma (`damska/panska`), skloňování (1 parfémů/kusů/objednávek, ~2 d), „Učení“, „Komentář (volitelné)“, chybějící diakritika (`api.ts:62` „Neplatny … zadané“, `AdminOrderDetailPage.tsx:151` „zakazník“), syrová ID (`uživatel #2`, `zakazník #12`), jargón (idempotency klíč, Klíč objednávky, „Slovníky“, „backend“), chybí **badge školní demo** | viz sekce 6 + `types.ts` (labely pro určení chybí), `CatalogPage.tsx:75,77`, `Header.tsx:41`, `AdminOrdersPage.tsx:61` | VERIFIED (browser + kód) | 4–6 h (helper na pluralitu + label slovník + ribbon + úpravy textů) | **nejviditelnější pro obhajobu** – řemeslný jazyk a profesionalita UI |
| P1-15 | Overlay `base/db-statefulset.yaml` má školní nodeAffinity natvrdo ve „snapshotu“ (při překopírování `k8s/` se workaround ztratí); `base/frontend-deployment.yaml` má starší komentář | `deploy/student-cluster/base/…` | VERIFIED (diff) | 2 h (patch + překopírovat base) | konzistence vlastní konvence |
| P1-16 | Chybí rate limiting login/registrace (brute-force nic nebrzdí) | `app/main.py` (žádný middleware) | VERIFIED (grep prázdný) | 3 h (slowapi nebo nginx `limit_req`) – bezpečnostníbaseline školy | |
| P1-17 | **PII v logech**: e-maily se logují při registraci i neúspěšném loginu – rozpor s `architecture.md:119` | `auth.py:83,93` | VERIFIED (můj log výstup obsahuje e-maily) | 0,5 h (maskovat) | GDPR/šablona |
| P1-18 | Ledger je **write-only**: schéma `SkladovyPohybOut` je mrtvé, žádné čtecí API | `schemas.py:293–300` | VERIFIED (grep + kód) | 4 h (`GET /api/admin/stock-moves` + UI) nebo 0,5 h smazat schéma | využití dat, které se sbírají |

### P2 – střední priorita (1.1.0–1.2.0)
| ID | Nález | Pracnost |
|---|---|---|
| P2-1 | Peníze se do JSON serializují jako **float** (backend počítá dobře přes Decimal, ale klient dostává binární double) – `schemas.py:61,75–77,184–194,223,243–246,254–255,273` + `float()` volání | 5 h (string serializace + test) |
| P2-2 | 422 validace echuje **plaintext heslo** ve `input` poli (žádný handler `RequestValidationError`) | 1,5 h |
| P2-3 | Prázdný default JWT secret → generuje se per-process; při 2 replikách bez nastavení tokeny křížově neplatí (v produkci nastaven je, ale selhání nastavení je tichý fail) | 1 h (fail-fast v prod) |
| P2-4 | Duplicitní politika hesla (`schemas.py:126–131` vs `cli_create_admin.py:37–43`) + duplicitní stránkování/zaokrouhlování | 2,5 h (sdílené utility) |
| P2-5 | `GET /api/orders` (historie zákazníka) **bez stránkování** – `orders.py:323–352` | 3 h |
| P2-6 | Sleva je mrtvá funkce (checkout vždy `sleva_procent=0`, `orders.py:251`) – vzorec v docs slibuje slevu | 0,5 h docs / 4 h implementace |
| P2-7 | `config.py` `extra="ignore"` skryje překlep v proměnné; `jwt_algorithm`/rozsah expirace bez validace | 0,5 h |
| P2-8 | Slovníky (`meta.py`) nefiltrují `aktivni` flag (dump ho má) | 0,5 h + test |
| P2-9 | Chybějící testy: CLI admin (0 %), alembic downgrade, rounding edge (x.005), admin stránkování edge | 4 h |
| P2-10 | Seed objednávka #1 v `conftest.py:74–77` je nekonzistentní (celkem 5189 vs výpočet 4910) | 0,5 h |
| P2-11 | Volné `>=` ranges bez lockfile + lokální venv 3.14 vs image 3.12 | 1–3 h (pip-compile) |
| P2-12 | CI nemá coverage threshold, lint ani e2e (Playwright smoke) | 2–4 h + 1–2 d |
| P2-13 | Obnova DB je ruční postup (3 kroky); žádný `restore.sh` + ověření `alembic_version` po obnově | 4 h |
| P2-14 | Záloha jen in-cluster PVC (retention 7) – nekryje katastrofu clusteru; off-site na škole | 4–8 h (dle dostupného storage školy) |
| P2-15 | Backend + migrační job dostávají přes `envFrom` i `MYSQL_ROOT_PASSWORD`; heslo zálohy je v argv (viditelné v `ps`) | 2,5 h |
| P2-16 | nginx bez bezpečnostních hlaviček (CSP, nosniff, X-Frame-Options) | 0,5–1 h |
| P2-17 | Token v `sessionStorage` (XSS-expozice – vědomě zdokumentované, bez refresh tokenu) | designová poznámka |
| P2-18 | A11Y balík: flash bez `aria-live`, chyby bez `role=alert`, `radiogroup` bez `role=radio`, chybí skip-link, focus jen na inputech, touch cíle < 44 px, sticky panely mohou překrývat zabalenoou hlavičku, 404 má `<button>` uvnitř `<Link>`, tabulky bez `scope`/`caption`, `aria-label` na span bez role, červená tečka badge „zjišťuji“, chybí `prefers-reduced-motion`, chybí print styly | 4–6 h |
| P2-19 | Filtry/stránkování nejsou v URL (po reloadu/zpět ztraceny) | 3 h |
| P2-20 | Per-field chyby 422 se sloučí na jednu obecnou větu (uživatel neví které pole); `noValidate` + HTML validace vypnuta bez vlastní náhrady | 4 h |
| P2-21 | Zastaralá abort věta „Požadavek byl zrušen novším hledáním“ leakuje do sekce Doprava (dev-only StrictMode artefakt – odhad), comment v `main.tsx:9` „harmless“ neplatí pro chybový stav | 1 h |
| P2-22 | Chybí startupProbe + explicitní `revisionHistoryLimit`/`terminationGracePeriodSeconds` u deploymentů | 1,5 h |
| P2-23 | Monitoring: NetworkPolicy blokuje scrape backendu; otázka na školu, zda má Prometheus | 1 h + dotaz |
| P2-24 | Chybí flow „zapomenuté heslo“ (žádná routa) – vyžaduje SMTP infrastrukturu školy | 4–6 h + dohoda |
| P2-25 | Externí Google Fonts (air-gapped/offline riziko); `color-mix()` bez fallbacku (odhad – starší prohlížeče) | 1 h (self-host) |
| P2-26 | Doporučený MySQL test souběhu košíku (viz poznámka 4.4 – nezodpovězená 500 v mém prvním běhu) | 2 h |

### P3 – nízká priorita / kosmetika
Komentářové chyby a překlepy (~1 h); mrtvé importy `Platba`/`TypPohybu` (0,2 h); mrtvý `file_template` v `alembic.ini` (0,1 h); `server_onupdate` no-op poznámka (0,2 h); `int(payload["sub"])` bez ošetření → 500 u deformovaného tokenu (0,5 h); `db_check_ms` zveřejněn (0,1 h); chybějící ID N4/N11/N12 v tabulce auditu (0,25 h); překlep v komentáři kustomizace (0,1 h); dev image běží jako root + `npm install` místo `npm ci` (0,5 h); workflow akce nepinned na SHA + chybí `timeout-minutes` (1 h); JWT chybí `iss/aud/jti` (0,5 h); anglicismy „checkout“/„role admin“ + nekonzistentní pomlčky + vodicí mezera v badge (0,5 h); nevyužitá data `pocet_parfmu` (0,5 h); chybí `og:`/`theme-color` meta (0,5 h); duplikace Pagination v admin (1 h); `setTimeout` flash bez cleanup (0,5 h); chybí `autoComplete="country-name"`, label textarea, `aria-describedby` (0,5 h); chybí light režim (2–4 h volitelné); **školní odevzdávací dokumentace DB (datový slovník + popis ER česky) chybí – pokud škola požaduje, 4–8 h**.

---

## 8. Roadmapa

### v1.0.1 – hotfix (~0,5 dne, bez změny schématu, běžný rolling update)
P0-1 až P0-4 + P1-8, P1-9, P1-10 + drobné a11y (404 button-in-link, aria-label badge). Tag `v1.0.1`, nasazení **jen se souhlasem školy**.

### v1.1.0 – robustnost a kvalita (3–5 dní)
Backend: P1-1 (zámek storno) + P1-7 (MySQL concurrency test – můj skript je hotový základ), P1-2 (oprava downgrade), P1-3 (indexy + naming convention), P2-2 (422 handler), P1-17 (maskovat e-maily), P1-16 (rate limit), P2-5 (stránkování historie).
K8s: P1-11 (PDB + topology), P1-12 (MySQL 2 Gi), P1-13 (kustomize CI), P1-15 (base drift), P2-13 (restore skript), P2-15 (secret rozdělení + `.my.cnf`).
CI: P2-12 (coverage threshold + ruff lint job).
Frontend: P1-14 (kompletní český text + pluralita helper + URCENI_LABEL + demo ribbon), P2-18 (a11y balík), P2-19 (filtry v URL), P2-21 (abort artefakt).

### v1.2.0 – funkce slíbené dokumentací (1–2 týdny)
P1-4 (admin katalog + zákazníci – CRUD), P1-18 (ledger read API + admin obrazovka skladu), P1-5 (zrušení objednávky zákazníkem – rozhodnout), P2-1 (peníze jako string), P2-20 (per-field validace + vlastní validace formulářů), P2-8 (filtr aktivni), P2-10 (seed), P2-11 (lockfile), P2-12 (e2e Playwright v CI), P2-14 (off-site záloha – po domluvě se školou), P2-23 (monitoring po zjištění školy), deploy gate přes GitHub Environments (s konzentem školy), P2-25 (self-hosted fonty), `og:` meta.

### v2.0.0 – major (3–6 týdnů, jen po rozhodnutí)
Tabulka produktových obrázků + galerie + nahrávání; plná administrace (CRUD produktů, kategorií, značek, dopravních metod + audit UI); reporting nad návrhovými VIEW (denní tržby, obrat skladu – viz 4.5); rozhodnutí o funkcionalitě slev (P2-6); úklid schématu v2 (CHECK zrcadlené v modelech, naming FK, labely určení); volitelně i18n (jen pokud škola požaduje); HA ladění; testcontainers pro integrální testy.

---

## 9. Doporučený postup implementace (až po tvém schválení)

1. **Branch `audit-f1-fixes`** → P0 + P1-8/9/10 → unit testy + lokální browser ověření → PR → po review sloučit → tag `v1.0.1` → nasadit **jen po souhlasu školy** (rolling update; žádná migrace DB).
2. P1 backend (zámky, downgrade, indexy, 422, PII, rate limit) + **MySQL concurrency test** do CI (marker `integration`).
3. P1 k8s balík (PDB, topology, MySQL memory, base drift, kustomize CI) – rollout okno se školou; ověřit probe + `kubectl rollout status`.
4. P1/P2 frontend balík (texty, pluralita, ribbon, a11y, URL filtry) → **v1.1.0**.
5. Rozhodnutí o rozsahu 1.2.0 (admin katalog vs. jen oprava docs; slevy; obrázky) – pak plnit.
6. **Pravidla zůstávají:** nic direkt na main bez review; nikdy nesahat na produkční DB; testy jen na syntetická data v izolovaném prostředí; školní podklady `docs/original/` read-only; tajné hodnoty nikdy do Gitu ani do logů; nasazení jen se souhlasem.

---

## 10. Použité dočasné nástroje a stav úklidu

- Izolovaná MySQL 8.4.2 (staženo z `cdn.mysql.com`, 259 MB archiv) v dočasné adresáři stroje – **server zastaven**, adresář lze smazat.
- QA databáze `eshop_parfemy` (head + syntetické objednávky #13–14 + 2 testovací účty), `qa_conc`, `qa_restore2`, `qa_empty` – **jen lokální**, produkce nedotčena.
- `pytest-cov` zůstal v lokálním venv (nedoporučeno commitovat bez zapojení do CI – P2-12); artifact `.coverage` smazán.
- `uvicorn` (8001/8010), `vite` (5173), Playwright prohlížeč – vše zastaveno/zavřeno.
- Pracovní strom repozitáře: **čistý** (`git status` prázdný po úklidu).
- Tento report je **untracked** (nebude committed bezvýhradně, pokud si nepřeješ).

---

## 11. Klíčové důkazní příkazy (pro zopakování)

```powershell
# unit + coverage
backend> .venv\Scripts\python.exe -m pytest -q --cov=app
# integrace na izolované MySQL
backend> $env:TEST_MYSQL_URL='mysql+pymysql://root@127.0.0.1:13306/eshop_parfemy'; .venv\Scripts\python.exe -m pytest -q -m integration
# alembic drift / rollback / bootstrap
backend> .venv\Scripts\python.exe -m alembic check
backend> .venv\Scripts\python.exe -m alembic downgrade 0001_baseline   # FAIL 1553
# souběžnostní koloběh (výstup 10/10 PASS) – skript konkurenčního checkoutu/storna
# browser testy – Playwright MCP (příběh katalog→košík→checkout→objednávka→admin storno)
# CI ověření
gh run list --repo JakubDr/eshop-parfemy --limit 8
```

*End of report – FAZE 1. Žádná implementace nebyla zahájena; četu na rozhodnutí.*
