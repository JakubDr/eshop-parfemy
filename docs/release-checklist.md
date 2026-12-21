# Release checklist – před každým nasazením (školský Kubernetes)

> VELORA 1.1.0 byla nasazena 21. 12. 2026. Výsledky uvádí `PROJECT_STATUS.md`. Tento seznam slouží pro další vydání.

Projdi všech 10 bloků. Bod, který na tomto stroji ověřit nelze (Docker,
cluster), převezmi od toho, kdo přístup má (CI / správce školy) – nic
nevynechávat.

## 1. Kód a testy (lokálně)
- [ ] `git status` – čistý pracovní strom
- [ ] `cd backend; .\.venv\Scripts\python.exe -m pytest -q` → pro 1.1.0 **119 passed, 13 skipped**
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
- [ ] V `hodiny` ověřit Ingress, poslední zálohu, původní revize a serverový diff podle `deployment.md` §6.
- [ ] U verze 1.1.0 měnit jen oba Deploymenty bez migrace. Nejprve ověřit backend a nové API, potom frontend.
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
- [ ] Zapsat stav po ověření podle §7 a uvést rozsah neprovedených testů.

## 11. Specifika 1.1.0
- [x] Schéma ani migrace se nezměnily.
- [x] `deploy/student-cluster/kustomization.yaml` uvádí dvakrát `newTag: "1.1.0"`.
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
