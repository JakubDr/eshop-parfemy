# Release checklist – před každým nasazením (školský Kubernetes)

> **Stav (2026-12-21):** verze **1.0.0 i 1.0.1** nasazeny na školním k3s
> clusteru `https://eshop.kube.sspu-opava.cz/` (node `sspu-worker-5`) – ověřeno.
> Verze **1.1.0 (redesign VELORA)** je připravena na lokální větvi
> `feature/velora-v1.1.0` – stav **READY FOR DEPLOYMENT**, čeká na souhlas
> člověka s merge/push/release. Tento checklist je opakovaný postup pro další
> nasazení / aktualizaci.

Projdi všech 10 bloků. Bod, který na tomto stroji ověřit nelze (Docker,
cluster), převezmi od toho, kdo přístup má (CI / správce školy) – nic
nevynechávat.

## 1. Kód a testy (lokálně)
- [ ] `git status` – čistý pracovní strom
- [ ] `cd backend; .\.venv\Scripts\python.exe -m pytest -q` → **118 passed, 13 skipped**
      (13 vyžaduje MySQL – marker `integration`, env `TEST_MYSQL_URL`;
      pokrytí unit testy 92 %)
- [ ] `cd frontend; cmd /c npm run typecheck` → bez chyby
- [ ] `cmd /c npm run build` → produkční build bez chyby
- [ ] `git diff --check` → prázdný (žádné whitespace chyby)

## 2. Bezpečnost
- [ ] sken tajemství (viz `docs/github.md` §7) → prázdný výsledek
- [ ] `git ls-files .env` → prázdný (`.env` nesmí být sledovaný)
- [ ] `k8s/secret.example.yaml` obsahuje jen placeholdery `<...>`
- [ ] `JWT_SECRET_KEY` je jen v Secretu (nikoli v ConfigMapu/manifestu)
- [ ] `docs/original/` nebylo nijak změněno (archiv školy – read-only)

## 3. Migrace
- [ ] `cd backend; .\.venv\Scripts\python.exe -m alembic history` →
      `0001 → 0002 → 0003 (head)`, lineární řetězec
- [ ] `.\.venv\Scripts\python.exe -m alembic upgrade head --sql` →
      DDL se vyrenderuje bez chyby
- [ ] pokud se měnily modely, ORM ↔ migrace sedí (typy sloupců)
- [ ] nová revize je **dopředně kompatibilní** (jen přidává, nic nemaže)
- [ ] aplikace probíhá skriptem `k8s_migrate.sh` (idempotentní) – ne ruční stamp

## 4. Obrazy (GHCR)
- [ ] oba `Dockerfile.prod` se sestaví (CI nebo lokálně `docker build`)
- [ ] obrazy pushnuty (CI při push / `release.yml` při tagu `v*`)
- [ ] balíček GHCR **Public** (nebo cluster má `ghcr-pull` pull secret)
- [ ] `k8s/kustomization.yaml` odkazuje na konkrétní tag (ne `latest`)

## 5. Školní prostředí (musí být známo PŘED aplikací)
- [ ] cílový namespace + přístupová pravidla
      (`kubectl auth can-i create deployments -n <ns>`)
- [ ] ingress hostname + ingressClassName + TLS (cert-manager nebo ruční certifikát)
- [ ] StorageClass (nebo ponechat defaultní) + velikost PVC (5 Gi DB + 2 Gi záloh)
- [ ] MySQL: uvnitř clusteru (initdb z dumpu) NEBO spravovaná DB školy
      (pak `k8s/external-db.example.yaml`)
- [ ] `eshop-secrets` + `db-initdb` + `backend-config` skutečně vytvořeny
      (`kubectl -n <ns> get secret,configmap`)
- [ ] `JWT_SECRET_KEY` v Secretu nastaven (bez něj se tokeny po restartu resetují)

## 6. Aplikace (jen s přístupem + souhlasem!)
- [ ] `kubectl diff -k k8s` – zkontrolovaný
- [ ] `kubectl apply -k k8s`
- [ ] `kubectl -n <ns> wait pod/db-0 --for=condition=ready --timeout=10m`
- [ ] `kubectl -n <ns> wait job/migrate --for=condition=complete --timeout=10m`
- [ ] `kubectl -n <ns> logs job/migrate` → "Migrace dokončeny. Aktuální revize: 0003_stock_history (head)"
- [ ] `kubectl -n <ns> rollout status deployment/backend` + `frontend`
- [ ] `kubectl -n <ns> get pods` – všechny Running/Completed

## 7. Funkční ověření po nasazení
- [ ] `https://<school-host>/api/health` → `{"status":"ok","db":"ok","db_check_ms":<ms>}`
      (pro ověřenou verzi 1.0.0: `https://eshop.kube.sspu-opava.cz/api/health`)
- [ ] katalog načítá produkty z DB (ne prázdný seznam)
- [ ] registrace + přihlášení fungují; token je v sessionStorage (ne cookie)
- [ ] košík: přidání položky přežije F5 (sessionStorage)
- [ ] checkout: objednávka + sklad se snížil + zapsán pohyb + historie
- [ ] duplikát checkoutu se stejným klíčem → 409 (ne druhá objednávka)
- [ ] cizí uživatel se stejným idempotency klíčem → 409 (ne cizí data)
- [ ] admin účet (CLI) + přístup jen přes `/api/admin/*` (zákazník → 403)
- [ ] logy backendu neobsahují hesla/PII (`kubectl -n <ns> logs deployment/backend`)

## 8. Zakázané činy (nikdy)
- [ ] před obnovou ze zálohy byl pořízen záloha aktuálního stavu
- [ ] nikdo nemá v ruce `kubectl delete pvc` na `mysql-data`
- [ ] nikdo nespouští ruční `alembic stamp` proti neověřené DB
- [ ] nikdo nepoužil `docker compose down -v` (vývojový stack)
- [ ] nikdo nepushl bez souhlasu

## 9. Rollback připraven
- [ ] znám `kubectl -n <ns> rollout undo deployment/backend`
- [ ] znám předchozí tag obrazu (pro `rollout undo` nebo `set image`)
- [ ] postup obnovy zálohy vyzkoušen na dočasné DB (nikoliv přímo na škole)
- [ ] kontaktní osoba školy pro nouzové stavy (správce clusteru)

## 10. Po skončení (předání stavu)
- [ ] tag `v*` + poznámka k releasu (co se změnilo, odkaz na CI běh)
- [ ] zápis do `docs/`, pokud bylo něco zjištěno (např. školní specifika)
- [ ] stav v protokolu školy: „NASAZENO“ teprve po ověření §7
      (do té doby jen „READY FOR DEPLOYMENT“) – u verzí 1.0.0 i 1.0.1 splněno a
      zápis proběhl (2026-12-20); u 1.1.0 zatím jen „READY FOR DEPLOYMENT“
      (čeká na souhlas s merge/push)

## 11. Specifikum pro 1.1.0 (frontend-only redesign VELORA)
- [ ] potvrzeno, že **schéma ani migrace se neměnily** (sekce 3 proto jen
      „žádná revize – nic nového“) – ověřeno `git diff main..HEAD -- backend/alembic`
- [ ] `k8s/kustomization.yaml` newTag nastaven na **v1.1.0** (ne 1.0.1)
- [ ] po nasazení zkontrolovat UI na clusteru (ne proti mocku):
  - [ ] katalog + hero + karty se 8 různými tvary flakonů
  - [ ] překryv tlačítka „Do košíku“ (střed tlačítka = tlačítko) – desktop i mobil
  - [ ] filtry z URL + chipy + stránkování; prázdný stav katalogu
  - [ ] stránky Značky a O projektu; patička; skip-link; demo pruh
  - [ ] mobil 390×844: menu toggle, přetečení 0, touch-cíle ≥ 44 px
  - [ ] `prefers-reduced-motion` respektován; kontrast textů
  - [ ] nákupní koloběh + administrace + 404; console errors nulové krom
        záměrných negativních testů
- [ ] badge API/DB už v hlavičce **není** – ověřit vizuálně (patří do administrace)
