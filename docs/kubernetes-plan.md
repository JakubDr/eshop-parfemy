# Kubernetes – plán → realita v `k8s/`

Původní text byl „jen přípravný“. Kompletní sada manifestů v adresáři `k8s/`
(Kustomize) je **NASAZENA a ověřena 2026-12-20** na školním k3s clusteru
`https://eshop.kube.sspu-opava.cz/` (verze 1.0.0, node `sspu-worker-5`).
Manifesty jsou strojem ověřené (YAML syntax, existence odkazů, LF konceňky
skriptu) a clusteru vyhovovaly (nasazení proběhlo bez problémů). Postup pro
**další** nasazení nebo aktualizaci: `docs/deployment.md` +
`docs/release-checklist.md`.

## Plán → realita (mapa souborů)

| plánovaná věc (2026-12) | realita |
|---|---|
| namespace.yaml | ✅ `k8s/namespace.yaml` (+ `namespace:` v kustomizaci) |
| backend-deployment + service | ✅ `backend-deployment.yaml`, `backend-service.yaml` (ClusterIP :80→8000) |
| frontend-deployment + service | ✅ `frontend-deployment.yaml`, `frontend-service.yaml` (:80→8080) |
| db-statefulset + PVC | ✅ `db-statefulset.yaml` (MySQL 8.4, PVC 5 Gi, initdb z ConfigMap) |
| db-service (headless + klasická) | ✅ `db-service.yaml` – headless `db` + volitelná ClusterIP `db-client` |
| configmap.yaml | ✅ `configmap.yaml` (DB_HOST/DB_PORT/DB_NAME/DB_USER, CORS_ORIGINS, JWT_ALGORITHM, JWT_EXPIRE_MINUTES) |
| secret.yaml.example | ✅ `secret.example.yaml` (jen placeholdery `<...>`) + skript `create-resources.ps1` |
| ingress.yaml | ✅ `ingress.yaml` (`/` → frontend, `/api` → backend; host/class/TLS = UPRAVIT) |
| networkpolicy.yaml | ✅ `networkpolicy.yaml` (default-deny + 4 povolené hrany) |
| jobs/migrate-job.yaml | ✅ `jobs/migrate-job.yaml` + `backend/k8s_migrate.sh` (idempotentní) |
| backups/backup-cronjob.yaml | ✅ `backups/backup-cronjob.yaml` + PVC 2 Gi |
| HPA | ❌ – záměrně vynecháno (malá zátěž; stačí `replicas: 2`) |
| monitoring v NetworkPolicy | ❌ – jméno/ns monitoringu školy neznáme; až škola řekne, přidej |

## Klíčová pravidla (platí i teď)

1. **MySQL**: StatefulSet + PVC (nebo spravovaná DB školy –
   `k8s/external-db.example.yaml`). Dump (`db/initdb`) se pouští jen při
   prvním startu na prázdném PVC přes `docker-entrypoint-initdb.d`.
   Žádné `--force-recreate` bez zálohy.
2. **ConfigMap vs Secret**: neheslové hodnoty do `configmap.yaml`;
   `DB_PASSWORD`/`MYSQL_ROOT_PASSWORD`/`JWT_SECRET_KEY` do Secretu
   `eshop-secrets` (vzniká přes `create-resources.ps1` nebo `kubectl`,
   nikdy necommitovat).
3. **Probes**: backend readiness/liveness na `/api/health`; frontend na
   `/healthz` (nginx); MySQL exec `mysqladmin ping`.
4. **Migrace**: Job spouští `backend/k8s_migrate.sh`, který **nejdřív
   ověří tabulky dumpu**, pak (jen pokud alembic nic neví) stampne
   `0001_baseline`, pak `upgrade head`. Celé je idempotentní – druhý běh
   je bezpečný no-op. Žádný ruční stamp naslepo.
5. **Zálohování**: CronJob `mysql-backup` (03:00, mysqldump gz, 7 posledních
   kusů) do PVC `backup-claim` – od nasazení (2026-12-20) běží denně.
   Off-site kopii řeší škola – záloha uvnitř clusteru proti katastrofě nestačí.
6. **Rollout**: RollingUpdate (backend 2 repliky, maxUnavailable 0),
   `kubectl rollout undo` pro návrat. Obrazy: konkrétní tag (`v*`),
   `latest` jen pro dočasné ověření.
7. **Ingress**: jedna doména, `/` → frontend, `/api` → backend; HTTPS
   (cert-manager nebo školský certifikát). Host/class/TLS jsou jako
   komentované příklady – škola doplní.
8. **NetworkPolicy**: default-deny ingress; povolené jen: ingress→frontend
   :8080, frontend→backend :8000, backend/migrate/backup→db :3306.
   (Monitoring/ns ingress controller – doplnit podle školy.)
9. **SecurityContext**: backend/migrate runAsUser 1000 non-root,
   frontend nginx-unprivileged uid 101, MySQL `fsGroup: 999` (entrypoint
   potřebuje root pro init – pokud to admission politika školy zakazuje,
   použij spravovanou DB). `readOnlyRootFilesystem` + prázdné `emptyDir`,
   `drop ALL`, `seccompProfile: RuntimeDefault`.
10. **Školní specifika NIKDY nehardcodovat**: namespace/storageClass/
    hostname/ingress class se mění jen v `k8s/kustomization.yaml` +
    `k8s/ingress.yaml` (+ PVC komentáře). Všechna rozhodnutí jsou na
    jednom místě.

## Odchylky od původního plánu (a proč)

1. **Kustomize** místo samostatných souborů jako celku – obrazy, namespace
   a labely se mění na jednom místě (`kustomization.yaml`).
2. **Frontend image je `nginxinc/nginx-unprivileged`** (uid 101, port 8080) –
   sedí ke `runAsNonRoot`; nginx šablona má SPA fallback + `/api` proxy
   konfigurovatelnou env (`BACKEND_HOST/BACKEND_PORT`).
3. **Migrace jako idempotentní skript** (`k8s_migrate.sh`): ověření dumpu →
   stamp baseline → upgrade na head. Pro čerstvou DB i DB importovanou jinde.
4. **Záloha na vlastním PVC (RWO)** – kompromis; off-site kopii musí škola
   řešit sama (viz `docs/deployment.md`).
5. **NetworkPolicy nepovoluje monitoring školy** – jméno/ns neznáme;
   přidat až podle školy.

## Odkud se vychází
- Lokální Compose služby `db/backend/frontend` odpovídají Deploymentům +
  Službám; jména jsou DNS jména ve jmenném prostoru.
- Klíče z `.env` (DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD/CORS_ORIGINS/
  JWT_SECRET_KEY/JWT_EXPIRE_MINUTES) = jména klíčů ConfigMap/Secret –
  backend nic přepisovat nemusí.

## Co bylo splněno při nasazení v1.0.0 (2026-12-20)
1. Rozhodnutí školy (host, ingress class, storage, namespace) zapracována do
   `k8s/kustomization.yaml` + `k8s/ingress.yaml` – aplikace běží na
   `https://eshop.kube.sspu-opava.cz/` (node `sspu-worker-5`).
2. GHCR balíčky publikovány – workflow „Publish Images (GHCR)“ na tagu
   `v1.0.0` (běh SUCCESS): `ghcr.io/jakubdr/eshop-parfemy-backend:1.0.0`,
   `ghcr.io/jakubdr/eshop-parfemy-frontend:1.0.0`.
3. `.\k8s\create-resources.ps1` + `kubectl apply -k k8s` + wait + ověření
   proběhly – postup viz `docs/deployment.md` + `docs/release-checklist.md`.
4. Denní zálohy běží (CronJob uvnitř clusteru, PVC, retention 7 kopií).
5. Manifesty clusteru (k3s + admission politika) vyhovovaly – nasazení
   proběhlo bez nutnosti úprav.
