# Plan nasazeni na skolsky Kubernetes (ZATIM NESEZPRAVAT)

Tento dokument je jen pripravene. Dokud nebezi localni Docker Compose a
aplikace neni projita testy, nic na Kubernetes neprenasi.

## Navrh dokumentu (budouci `k8s/`)

```
k8s/
  namespace.yaml
  backend-deployment.yaml   # + Service (ClusterIP), + HPA volitelne
  backend-service.yaml
  frontend-deployment.yaml  # nginx + statiky (vite build)
  frontend-service.yaml
  db-statefulset.yaml       # MySQL 8.4 + PVC (nebo spravovana DB skoly)
  db-service.yaml           # headless + klasicke jmeno
  configmap.yaml            # DB_HOST/DB_NAME/DB_USER (bez hesel)
  secret.yaml.example       #MYSQL_PASSWORD + MYSQL_ROOT_PASSWORD (ne commity!)
  ingress.yaml              # TLS, cesta / -> frontend, /api -> backend
  networkpolicy.yaml        # DB pristupna jen z backend namespace
  jobs/
    migrate-job.yaml        # alembic upgrade head, backoffLimit: 0
  backups/
    backup-cronjob.yaml     # mysqldump do PVC / offsite objektovy storage
```

## Klíčová pravidla

1. **MySQL**: StatefulSet + PVC (nebo skolska spravovana MySQL, pokud existuje).
   Ochrana dat: zadny `--force-recreate` bez zalohy. Pri prvnim nasazeni
   init job importuje dump pouze pokud je DB prazdna (kontrola `COUNT(*)`).
2. **ConfigMap vs Secret**: `DB_HOST/DB_PORT/DB_NAME/DB_USER/CORS_ORIGINS` do
   ConfigMap; `DB_PASSWORD` do Secret (nebo externi secret store skoly).
3. **Probes**: backend `readinessProbe /api/health` (5 s), `livenessProbe`
   (10 s); frontend staticky probe na `/`; MySQL probe `mysqladmin ping`.
4. **Migrace**: Alembic jako Job pred rolloutem backendu (ne v init kontajneru
   opakovaně). Po dump-importu provest `alembic stamp head`.
5. **Zalohovani**: denni `mysqldump` do oddeleneho PVC / objektového storage,
   uchovavani 7 dennich + 4 mesicnich kopii; obnovu pravidelne testovat.
6. **Rollout**: RollingUpdate backend (2 repliky), frontend (1–2 repliky).
   `kubectl rollout undo` pro navrat.
7. **Ingress**: jedna domena, `/` na frontend, `/api` na backend; HTTPS
   (cert-manager nebo skolsky certifikat).
8. **NetworkPolicy**: DB prijima tcp 3306 jen z backendu + monitoringu.

## Odkud se vychazi
- Localni Compose sluzby `db/backend/frontend` odpovidaji budoucim Deployments
  + Services, jména se jen prevedou na DNS jmena ve jmenném prostoru.
- Promenne z `.env` maji stejne jmeno jako klic ConfigMap/Secret –
  backend nic prepisovat nemusí.

## Priorita
Tento dokument se aktivizuje az po fazi 4 (obsahove rozssireni) a po
dostatecnem testovani na localni zatezi.
