# Nasazení na Kubernetes (školský cluster) – kompletní postup

## VELORA 1.4.0 · stav po převzetí 23. 12. 2026

Odpojení webové služby ve 22:41:37 SEČ, připojení ve 22:49:07,
potvrzení veřejného HTTPS a OpenAPI 1.4.0 ve 22:49:11. Od zahájení
do potvrzení dostupnosti uplynulo 7 minut 34 sekund. Po zastavení zápisů
proběhla [ověřená obnova a migrace](migrations.md). Nejdříve se spustily
a ověřily oba backendy, poté oba weby a jejich proxy. Verze se nepřekrývaly.
Návrat nebyl potřeba. Původní DB a oba svazky zůstaly beze změny konfigurace.

| Deployment | Revize | Ready | Ověřený digest na obou podech |
|---|---|---|---|
| backend | 8 → 9 | 2/2 | `sha256:cf7bd38bba452fada2c063de1c4b457d8d1ef62bbf5d51948bfa63b91cdecee2` |
| frontend | 7 → 8 | 2/2 | `sha256:866be2a52a60b241d631d7f967d8246cb4cc9b5b07e9d824bac43bce54df4535` |

MySQL 8.4 byla připravená 1/1, všech pět podů mělo nula restartů.
Ověřeno přesměrování HTTP na HTTPS, omezení portu 8080 na zdroj Ingressu,
vyhodnocení klientské IP i při přidaných testovacích hlavičkách a shoda
podpisového klíče replik. Dočasná diagnostická cesta byla odstraněna.
Globální protokoly školy nebyly dostupné. Backend vynucuje Secure,
`MAIL_MODE=disabled` a `DEMO_PAYMENTS=true`. Doručování a pracovník pošty
zůstávají vypnuté. HTML a API vracejí `no-store`, verzované JS a CSS
`public, max-age=31536000, immutable`.

### Expirace a rozdíl proti předloze

Školní overlay záměrně vytváří `expire-orders` pozastavený. V provozu byl
po samostatné kontrole aktivován každých 5 minut v UTC, s `Forbid` a bez
opakování Jobu. Před aktivací neměla žádná historická objednávka lhůtu
a kontrola bez zápisu našla nula kandidátů. První úspěch 22:51:10 SEČ,
nula storen. Běžící úloha používá `python -m app.cli_expire_orders --apply`.

Živá úloha i předloha obsahují init kontejner `wait-for-mysql`. V transakci
pouze pro čtení ověří `db-0`, `eshop_parfemy` a revizi `0005_security`.
Při chybě připojení zkusí nejvýše deset pokusů s odstupem tří sekund.
Zápisy neopakuje. Při další migraci zkontrolujte očekávanou revizi.

**Rozdíl k prověření (24. 12. 2026)** · Hlavní kontejner expirace má živě
požadavky CPU/paměti `1m/1` a limity `4/2Gi`, v předloze `50m/128Mi`
a `500m/256Mi`. Před další změnou ověřte pravidla namespace a původ rozdílu.
Nepřepisujte živou specifikaci hromadným apply. Při návratu nejprve
pozastavte plánovač a vyčkejte na běžící Job. Po nových zápisech nevracejte
starý dump přes živou DB. Platí [řízený postup návratu](RELEASE-V1.4.0.md).

## Historické revize a digesty GHCR

Místní záznam z 22. 12. 2026 (`81ac39d`). Verze 1.3.0 tehdy prošla
bez migrace. Před návratem ověřte shodu s aktuálními obrazy i specifikacemi.

| Deployment | 1.2.0 před změnou | 1.3.0 po změně |
|---|---|---|
| backend | 7 · `a9cc07b161259fd1b16e1f8adfc087e368546d722932273cb57a80b3a5cb8cee` | 8 · `fd55ebb01b1278a41c22cb4e977830be0e7621c09dfb7375bb1e13c17c93a716` |
| frontend | 6 · `a2bb076370889dae5c91ae9a3b82adba27eeb335b7520402b7398bc3776d63e0` | 7 · `89aba84f317b7c9edfbfe5dfdeec518a86d86c91f12ddaf6c5eb8a800d1cc408` |

## Aktualizace 1.2.0 → 1.3.0

V kontextu `student-cluster`, namespace `hodiny`, ověřte před změnou zálohu,
PVC, identitu obrazů, shodu klíčů a revize. Po CI a vydání upravte oba tagy
samostatným PR. Použijte pouze `kubectl set image` pro konkrétní Deployment
po serverovém dry-runu a porovnání specifikace. Nespouštějte migraci ani celý overlay.

1. Aktualizujte backend. Klient 1.2.0 po 401 odstraní relaci. Dokud běží
   staré repliky, mohou ještě vydat token bez verze relace. Po dokončení
   se přihlaste znovu. Během přechodu neprovádějte administrativní změny.
2. Ověřte obě repliky, podpisový klíč, HTTPS, verzi API, katalog a odmítnutí
   anonymního přístupu. Poté aktualizujte frontend a ověřte obě repliky a UI.
3. Při vážné chybě vraťte změněné obrazy na ověřené digesty 1.2.0 v pořadí
   frontend, backend. Po každé změně ověřte rollout, digesty a dostupnost.
   Starý backend nekontroluje verzi relace, takže může znovu přijmout dosud
   neexpirované tokeny. Při bezpečnostním incidentu posuďte toto riziko před návratem.

Nginx zaznamenává URL. Pro hledání kontaktů používejte jen hlavičku
`X-Admin-Search`. Parametr `q` může skončit v logu proxy. V protokolech
nesmí být autorizační ani vyhledávací hlavičky či těla požadavků.
Globální logování školního Ingressu spravuje škola.

## 0. Co si vyžádej od školy (rozhodnutí musí být známá PRED aplikací)

| rozhodnutí | kde se nastavuje | příklad |
|---|---|---|
| namespace | `k8s/kustomization.yaml: namespace` + skript `-Namespace` | `eshop` |
| StorageClass | nechat prázdné = defaultní třída; nebo odkomentovat v PVC | `local-path`, `csi-nfs` |
| hostname ingressu | `k8s/ingress.yaml: host` | `eshop.skola.example.cz` |
| ingress class | `k8s/ingress.yaml: ingressClassName` | `nginx`, `traefik` |
| TLS certifikát | `k8s/ingress.yaml: tls` + anotace cert-manageru nebo ruční Secret | `letsencrypt` |
| přístup na GHCR | public balíček, nebo `ghcr-pull` secret (komentář v deploymentech) | – |
| MySQL uvnitř / vně clusteru | `k8s/external-db.example.yaml` | – |

## 1. Obrazy (GHCR)

Obrazy publikuje CI: `.github/workflows/ci.yml` (při push – tag podle
vetve/SHA) a `.github/workflows/release.yml` (pri tagu `v*` – plné
publikace). Jména:
`ghcr.io/<OWNER>/<REPO>-backend`, `ghcr.io/<OWNER>/<REPO>-frontend`.

Lokální sestavení aktuální větve je popsáno v [README](../README.md).
Publikace vyžaduje zvláštní souhlas.

Balíček GHCR je výchoze **Private** – pro cluster ho buď nastavíš na
**Public** (GitHub → Packages → <balíček> → Package settings → Make
public), nebo vytvoříš `ghcr-pull` docker-registry secret (viz komentář
v `k8s/backend-deployment.yaml`).

## 2. Namespace, Secret a ConfigMap (PRED aplikací!)

Tajemství se **nikdy** nedostávají do repozitáře. Doporučený postup:
```powershell
cd <kořen repozitáře>/eshop-app
.\k8s\create-resources.ps1        # ptá se na hesla skrytě (SecureString)
```
…nebo ručně (PowerShell):
```powershell
kubectl create namespace eshop
kubectl -n eshop create configmap db-initdb `
  --from-file=01-eshop_parfemy.sql=db/initdb/01-eshop_parfemy.sql
kubectl -n eshop create secret generic eshop-secrets `
  --from-literal=DB_PASSWORD='<heslo-uctu-eshop_app>' `
  --from-literal=MYSQL_ROOT_PASSWORD='<root-heslo>' `
  --from-literal=JWT_SECRET_KEY='<48 bajtů náhodných, např. openssl rand -base64 48>'
```
Přehled klíčů:
- `DB_PASSWORD` – heslo účtu `eshop_app` (používá backend i migrace; MySQL
  image účet vytvoří sám při prvním startu).
- `MYSQL_ROOT_PASSWORD` – jen inicializace DB + zálohovací CronJob;
  aplikace ho nepoužívá.
- `JWT_SECRET_KEY` – podpis JWT. **Změna = odhlášení všech uživatelů**
  (staré tokeny přestanou platit) – měň jen při mimořádné události.

## 3. Upravit manifesty (školská specifika)

1. `k8s/kustomization.yaml` – `images:` obsahují `ghcr.io/jakubdr/eshop-parfemy-{backend,frontend}`
   – GHCR vyžaduje v referenci MALÁ písmena (repozář `JakubDr/...` se na GHCR
   normalizuje na lowercase; velká písmena = `InvalidImageName`). `newTag:` je
   `"1.0.0"` – release tag z `release.yml` (na GHCR bez prefixu `v`, metadata-action
   ho ořezává). Tagy `1.0`, `latest`, `main`, `sha-<krátké SHA>` na GHCR také existují.
2. `k8s/ingress.yaml` – `host: <school hostname>`, `ingressClassName:
   <school controller>`, blok `tls:` podle rozhodnutí školy.
   Pozn.: pro školní k3s cluster je připraven hotový overlay
   `deploy/student-cluster/` (namespace `hodiny`, nginx ingress,
   `*.kube.sspu-opava.cz` DNS, cert-manager `letsencrypt-prod`,
   `csi-rbd-sc`) – viz oddíl „Školský overlay“ níže.
3. PVC (`db-statefulset.yaml`, `backups/backup-cronjob.yaml`) – nechat
   bez `storageClassName` (defaultní třída), nebo odkomentovat řádek
   s třídou školy.
4. `k8s/configmap.yaml` – `CORS_ORIGINS` měň jen pokud API expose-uješ
   samostatně na jinou origem (běžný režim: nginx frontendu proxyuje
   `/api` na tutéž origem → CORS se neuplatní).
5. Volitelně `imagePullSecrets` (komentáře v backend/frontend deploymentech
   a v migračním Jobu).

## 4. Aplikace + migrace (postup po sobě)

```powershell
cd <kořen repozitáře>/eshop-app
kubectl diff -k k8s                # preview – vždy zkontrolovat
kubectl apply -k k8s
kubectl -n eshop get pods -w       # náběh: db-0 nejdřív, pak backend/frontend
kubectl -n eshop wait pod/db-0 --for=condition=ready --timeout=10m
kubectl -n eshop wait job/migrate --for=condition=complete --timeout=10m
kubectl -n eshop logs job/migrate  # ocekavej: "Migrace dokončeny. Aktuální revize: 0003_stock_history (head)"
```
Migrační Job je idempotentní (nejdřív ověří tabulky dumpu – viz
`docs/migrations.md`). Pokud selže, protože MySQL ještě nenaskočila:
```powershell
kubectl -n eshop delete job migrate
kubectl apply -f k8s/jobs/migrate-job.yaml
```
**Nikdy** nespouštěj ruční `alembic stamp` proti DB, jejíž obsah neznáš –
skript v Jobu DB ověřuje za tebe.

## 5. Ověření po nasazení

```powershell
kubectl -n eshop get deploy,svc,pvc,job,cronjob,netpol
kubectl -n eshop rollout status deployment/backend
kubectl -n eshop rollout status deployment/frontend
Invoke-RestMethod https://<school-host>/api/health    # {"status":"ok","db":"ok","db_check_ms":<ms>}
```
Prohlížeč: `https://<school-host>/` – katalog, detail, registrace,
přihlášení, košík, checkout, historie objednávek. Pro první účet správce použijte
[postup založení správce](ADMIN_ACCOUNT.md).

### 5.1 Školský overlay – `deploy/student-cluster/` (k3s + Rancher, nasazeno 2026-12-20)

Hotový overlay nasazuje aplikaci do namespace **`hodiny`** (Rancher projekt
`p-6dsz7`, plná práva účtu studenta) vedle jiné aplikace školy. Vlastní
namespace `eshop` se přes Rancher webhook nepodařilo vytvořit (orphan bez rolí).

Co overlay řeší (proti upstream `k8s/`):
- `namespace: hodiny`, obrazy `ghcr.io/jakubdr/eshop-parfemy-{backend,frontend}:1.1.0`
- `base/` je snapshot manifestů – kustomize zakazuje `../` mimo overlay
- ingress patch: `host: eshop.kube.sspu-opava.cz` (wildcard DNS → NAT na
  `192.168.55.4`), `ingressClassName: nginx`, cert-manager anotace
  (`letsencrypt-prod` ClusterIssuer + `http01-edit-in-place`), TLS secret
  `eshop.kube.sspu-opava.cz-tls` – certifikát vydán a platí (VERIFIED)
- NetworkPolicy pouze škálované (`np-allow-*`) BEZ default-deny – default-deny
  by odřízl cizí aplikaci `xxx` ve sdílené namespace
- `base/db-statefulset.yaml`: dočasná nodeAffinity `NotIn workernew2-stud`
  (node plugin Ceph CSI na tomto uzlu má trvale zaseknutou `MountDevice` –
  po opravě pluginu školy lze odstranit)
- `base/frontend-deployment.yaml`: `nginx-conf` emptyDir na `/etc/nginx/conf.d`
  (stejný fix je kini i upstream)
- `base/backup-cronjob.yaml` + `backup-nodeaffinity-patch.yaml`: zálohy
  `mysqldump` přes TCP každou noc 03:00 do PVC `backup-claim` (2 Gi,
  csi-rbd-sc, retention 7 souborů); patch přidává `fsGroup: 1000` (zápis do
  Ceph RBD PVC) a `nodeAffinity NotIn workernew2-stud`. Ověřeno testovacím
  jobem 2026-12-20: dump 7,3 kB gzip / 31,7 kB raw, 15× CREATE TABLE,
  `gzip -t` OK.

Vytvořeno out-of-band (ne v overlayi, aby se hodnoty nedostaly do Gitu):
`eshop-secrets` (DB_PASSWORD, MYSQL_ROOT_PASSWORD, JWT_SECRET_KEY – generováno
lokálně RNG), `db-initdb` ConfigMap ze školního dumpu, `backend-config` je součást overlaye.

Před aktualizací ověřte kontext `student-cluster`, namespace `hodiny` a Ingress `eshop` s hostitelem `eshop.kube.sspu-opava.cz`.

Ověřeno 2026-12-20 (VERIFIED): `https://eshop.kube.sspu-opava.cz/` – katalog
20 produktů z DB, registrace/login/košík/checkout (dobírka)/idempotence/ledger
15/15 PASS E2E, `/api/health` `db ok`, HTTP→HTTPS 301, TLS platí.

## 6. Aktualizace verze a rollback

Pro 1.1.0 se v `deploy/student-cluster/kustomization.yaml` mění pouze dvě hodnoty `newTag`. Neaplikujte celý overlay. Obsahuje i migrační Job, který toto vydání nepotřebuje.

Před změnou ověřte úspěšnou zálohu, původní revize, digesty a serverový dry-run. V každém Deploymentu se smí změnit pouze obraz. Vyčkejte na obě repliky backendu, ověřte digesty, `/api/health`, verzi a pole košíku v `/openapi.json` a odpověď `/api/products`. Teprve potom aktualizujte frontend a ověřte oba pody a veřejné rozhraní.

| Deployment | 1.0.1 před změnou | 1.1.0 po změně |
| --- | --- | --- |
| backend | revize 3, po návratu 5 · `06fddf8fc95300fa662978a975fb8fdca234b0146702fa425123e0584e73b7ab` | revize 6 · `c20c013e27e7e1dc698855896203028342063c4ed9dd7fb81d1a25c392abf375` |
| frontend | revize 4 · `fa33844b58f5c9eda6a33ac4dfb8f9c5152986672ea8f60056af746fcf07cdd4` | revize 5 · `82b0aae6acd4a60cbf5cbee739570d7b0d031721476ea5e07fe236bbc7d73902` |

Tabulka uvádí SHA-256 indexů GHCR. Při návratu z tohoto stavu nejprve ověřte, že cílové revize stále odpovídají 1.0.1. Vraťte frontend na revizi 4 a vyčkejte na dokončení. Pokud je nutné vrátit i backend, použijte revizi 5 a znovu zkontrolujte health, databázi a katalog. Klient 1.0.1 funguje i proti API 1.1.0.

`alembic downgrade` na živé DB **nikdy** – schémata jen přibývají.

## 7. Zálohování a obnova

Zálohy: CronJob `mysql-backup` každou noc 03:00 → `mysqldump` gz do PVC
`backup-claim` (ponechává 7 posledních). Ruční spuštění:
```powershell
kubectl -n eshop create job --from=cronjob/mysql-backup zaloha-rucni-now
kubectl -n eshop wait job/zaloha-rucni-now --for=condition=complete --timeout=10m
kubectl -n eshop logs job/zaloha-rucni-now
```
Stažení zálohy mimo cluster (pomocný pod s PVC – pokud storage/CNI
umožňuje):
```powershell
kubectl -n eshop run zal-hod --image=busybox --restart=Never --overrides='{
  "spec": {
    "securityContext": {"runAsNonRoot": true, "runAsUser": 1000},
    "containers": [{"name": "c", "image": "busybox", "args": ["sleep", "3600"],
                    "volumeMounts": [{"name": "bk", "mountPath": "/backups"}]}],
    "volumes": [{"name": "bk", "persistentVolumeClaim": {"claimName": "backup-claim"}}]
  }
}'
kubectl -n eshop cp zal-hod:/backups/<soubor>.sql.gz .\zaloha.sql.gz
kubectl -n eshop delete pod zal-hod
```
**Off-site kopii pořizuj pravidelně** – záloha uvnitř stejného clusteru
proti katastrofě nestačí.

Obnova (POZOR – přepisuje DB):
1. Pokud v DB něco je, **nejdřív zálohuj aktuální stav** (ruční Job výše).
2. Obnovu vždy ověř na dočasné kopii (např. místní MySQL z compose) –
   nikdy ne přímo na školní DB bez vyzkoušení.
3. Nahraj rozbalený `.sql` soubor do MySQL (přes `kubectl cp` do podu
   `db-0` a `mysql -u root -p"$MYSQL_ROOT_PASSWORD"` uvnitř), nebo
   nástrojem školy. Dump obsahuje `DROP TABLE IF EXISTS` – obnova
   tabulky **předepíše** zálohovaným stavem.

## 8. Varianta: spravovaná MySQL školy (bez DB StatefulSetu)

Viz `k8s/external-db.example.yaml` (komentáře + návod). Zkrátka:
- vyň `db-statefulset.yaml`, `db-service.yaml` a `backups/backup-cronjob.yaml`
  z `resources` v `k8s/kustomization.yaml`,
- `DB_HOST/DB_NAME/DB_USER` uprav v `configmap.yaml`, `DB_PASSWORD` +
  `JWT_SECRET_KEY` dej do Secretu (root heslo pak netřeba),
- dump nahraj nástrojem školy (initdb volum tam neexistuje), pak spusť
  migrační Job (skript ověří tabulky dumpu + stamp + upgrade).

## 9. Troubleshooting (časté příznaky)

| příznak | nejčastější příčina | co dělat |
|---|---|---|
| `ImagePullBackOff` | soukromý GHCR balíček | balíček Public, nebo `ghcr-pull` secret + `imagePullSecrets` |
| `CreateContainerConfigError` | chybí Secret/ConfigMap (`eshop-secrets`, `db-initdb`, `backend-config`) | `kubectl -n eshop describe pod <pod>` |
| `CrashLoopBackOff` + log "Access denied" | `DB_PASSWORD` v Secretu ≠ heslo účtu v MySQL | sjednotit (viz poznámka ke kroku 2) |
| readiness probe vrací 503 | DB nedostupná / špatné `DB_HOST` | `kubectl -n eshop logs pod/db-0`; `DB_HOST` musí být `db` |
| PVC `Pending` | žádná default StorageClass / RWO na jiném uzlu | `kubectl describe pvc`; nastavit `storageClassName` |
| Job `migrate` selže ("DB neobsahuje očekávané tabulky") | dump nenahrán (PVC nebylo prázdné) | ověřit `db-initdb` + logs `db-0`; dump nahraj, pak Job zopakovat |
| `AlreadyExists`/`immutable` při apply | Job/CronJob už existuje se starým spec | `kubectl -n eshop delete job migrate` (nebo cronjob) pak apply |
| `502/503` z ingressu | špatná ingress class / hostname / probe | `kubectl -n eshop describe ingress eshop` |
| token po restartu API neplatí | `JWT_SECRET_KEY` chybí v Secretu (aplikace si generuje vlastní) | nastavit `JWT_SECRET_KEY` v Secretu |
| `409` u checkoutu | idempotency klíč už byl použit | záměrné chování – opakované použití stejného klíče je ochrana proti duplicitní objednávce; klient vždy generuje nový klíč |

## 10. Co nikdy ne

- `kubectl delete pvc` / `delete statefulset` bez zálohy – **trvalá ztráta dat**.
- `alembic stamp`/`upgrade` proti DB neznámého obsahu ručně – vždy jen
  přes ověřený Job (`k8s_migrate.sh` DB před stampem prověří).
- `docker compose down -v` – maže vývojové volumy (platí i pro vývoj).
- komitovat `.env`, Secret s reálnými hodnotami, či tokeny (viz `docs/github.md`).
- `latest` tag v produkci – vždy konkrétní tag `v*`.
- `git push` bez souhlasu – nikdy.
