# GitHub – repozitář, CI, GHCR, releasy

> **Stav (2026-12-20):** repozitář `https://github.com/JakubDr/eshop-parfemy`
> je na GitHubu a **je odeslán a zprovozněn** – CI je zelený (poslední běh
> `main` SUCCESS), workflow „Publish Images (GHCR)“ na tagu `v1.0.0` proběhl
> úspěšně (obrazy `ghcr.io/jakubdr/eshop-parfemy-backend:1.0.0` a
> `ghcr.io/jakubdr/eshop-parfemy-frontend:1.0.0` publikovány) a GitHub Release
> „v1.0.0 – e-shop s parfemy (nasazeno + overeno)“ je publikován.

## 1. Připojení lokálního repozitáře k GitHubu (provedeno)

```powershell
cd <kořen repozitáře>/eshop-app
git remote -v   # připojeno: origin → https://github.com/JakubDr/eshop-parfemy.git
git remote add origin https://github.com/JakubDr/eshop-parfemy.git
```
Přidání `origin` je nenásilné – pokud by tam už něco bylo, nic nepřepisovat.

## 2. Push větví (provedeno)

Pushnuto je – `main` i vývojové větve jsou na GitHubu a CI u posledního běhu
`main` vyšel zeleně (SUCCESS). Pravidlo „push jen po souhlasu“ platí i pro
další pushy.

```powershell
cd <kořen repozitáře>/eshop-app
git push -u origin <větev>
```

## 3. Co kontrola CI dělá (`.github/workflows/ci.yml`)

Při pushi na `main`/`feature/**` a u každého PR běží 4 joby
(poslední běh `main` SUCCESS, 2026-12-20):

| job | co ověří |
|---|---|
| `backend-unit` | 118 unit testů (SQLite náhrada, bez DB) |
| `backend-integration` | MySQL 8.4 + školní dump + 12 integračních testů + **živá aplikace migrací** (`stamp 0001_baseline` → `upgrade head` → kontrola vzniklých tabulek) na dočasné DB |
| `frontend` | `tsc --noEmit` + `vite build` + archiv artefaktu |
| `docker-build` | build obou `Dockerfile.prod`; **push na GHCR jen při push na main/feature (ne u PR)** |

Oprávnění: `contents: read` (default), `packages: write` jen u docker-jobu
(nejnižší možné). `concurrency` ruší starý běh stejné větve.

## 4. Publikace image na GHCR (`.github/workflows/release.yml`)

- Spouští se: push tagu `v*` (např. `v1.0.0`) nebo ručně přes
  **Actions → Publish Images (GHCR) → Run workflow** (pole `tag`).
- Vytvoří a pushne `ghcr.io/JakubDr/eshop-parfemy-backend` a
  `ghcr.io/JakubDr/eshop-parfemy-frontend` (tagy: verze, `major.minor`,
  `latest` při tag pushi, SHA).
- Používá `GITHUB_TOKEN` – **žádné uložené klíče v repozitáři**.
- Provedeno 2026-12-20 – běh na tagu `v1.0.0` SUCCESS; publikovány obrazy
  `ghcr.io/jakubdr/eshop-parfemy-backend:1.0.0` a
  `ghcr.io/jakubdr/eshop-parfemy-frontend:1.0.0` (GHCR owner se normalizuje
  na malá písmena).

### Viditelnost balíčku (důležité pro cluster)
GHCR balíček je výchoze **Private**. Cluster si ho stáhne jen:
a) pokud ho nastavíš na **Public**: GitHub → profil → Packages →
   <balíček> → Package settings → **Make public** (pro školní projekt
   doporučené – cluster pak nepotřebuje žádný pull secret); nebo
b) přes pull secret `ghcr-pull` (docker-registry + PAT s `read:packages`) –
   viz komentář v `k8s/backend-deployment.yaml`.

## 5. Branch model

- `main` – stabilní základ (tag `v1.0.0`, mergnuto přes #2/#3 – opravná vlna
  1.0.1, nasazeno + ověřeno).
  Ochrana na GitHubu: Settings → Branches → Add rule: vyžadovat PR + status
  checks (CI joby), zakázat force push.
- Vývojové větve `feature/**` (fáze 2 + příprava nasazení) – history:
  `feature/phase-2-commerce`; aktuálně `feature/velora-v1.1.0` (redesign
  VELORA, zatím **jen lokálně**, bez pushe).
- Opravárenské větve `fix/**` – history: `fix/v1.0.1` (mergnuto).
- Příští práce: další větev `feature/<název>` nebo `fix/<název>` z aktuální
  `main` – domluv.
- **`git push` jen po tvém souhlasu** – pravidlo projektu.

## 6. Tag nové verze

```powershell
cd <kořen repozitáře>/eshop-app
git tag -a v1.0.0 -m "Fáze 1+2 + produkční prepare"
git push origin v1.0.0        # až po souhlasu – spustí release.yml → GHCR
```
Pak v `k8s/kustomization.yaml` nastav `newTag: "1.0.0"` (ne `latest`).
Na GHCR tag vzniká BEZ prefixu `v` (`metadata-action` ho ořezává) – release
`v1.0.0` tedy vytvoří image tagy `1.0.0`, `1.0`, `latest`, `main`, `sha-*`.
(Provedeno 2026-12-20 – tag `v1.0.0` na `0e5d383`, oba image na GHCR ověřeny,
`newTag` nastaven ve `k8s/kustomization.yaml` a GitHub Release „v1.0.0 –
e-shop s parfemy (nasazeno + overeno)“ publikován.)

## 7. Co MUSÍ zůstat mimo GitHub

- `.env` (v `.gitignore`) – nikdo ho nikdy nekomituje.
- `k8s/secret.example.yaml` – jen šablona s placeholdery `<...>`,
  skutečné hodnoty vznikají jen přes `kubectl`/`create-resources.ps1`.
- Hesla, PAT, tokeny – v repozitáři nikdy. Kdyby přece jen někam unikly:
  **okamžitě je rotuj** (vyměň) – historie Gitu je spolehlivě neodstraní.
- Kontrola tajemství před commitem (vždy):
```powershell
cd <kořen repozitáře>/eshop-app
git grep -nI -E 'eyJ[A-Za-z0-9_-]{20,}|BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}' -- . ':(exclude)docs/original'
git ls-files .env
```
(prázdný výstup obou příkazů = čistý stav)
