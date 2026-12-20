# GitHub – repozitář, CI, GHCR, releasy

> **Stav (2026-12-20):** repozitář `https://github.com/JakubDr/eshop-parfemy`
> je vytvořen (prázdný, Private). Vše je zatím jen lokálně – **nic nebylo
> odesláno**. Push vyžaduje tvůj souhlas (a přihlášení k účtu).

## 1. Připojení lokálního repozitáře k GitHubu

```powershell
cd C:\Users\x\AI-Work\JinyProjekt\eshop-app
git remote -v   # musí být prázdný, než přidáme origin
git remote add origin https://github.com/JakubDr/eshop-parfemy.git
```
Přidání `origin` je nenásilné – pokud by tam už něco bylo, nic nepřepisovat.

## 2. První push vývojové větve (až dáš souhlas)

```powershell
cd C:\Users\x\AI-Work\JinyProjekt\eshop-app
git push -u origin feature/phase-2-commerce
```
`main` (fáze 1, commit `14ff27c`) zatím na GitHub nedávej – držíme ji lokálně
jako stabilní základ; na GitHub jde vývojová větev. Až bude hotová a CI
zelený, slouč přes Pull Request.

## 3. Co kontrola CI dělá (`.github/workflows/ci.yml`)

Při pushi na `main`/`feature/**` a u každého PR běží 4 joby:

| job | co ověří |
|---|---|
| `backend-unit` | 108 unit testů (SQLite náhrada, bez DB) |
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

### Viditelnost balíčku (důležité pro cluster)
GHCR balíček je výchoze **Private**. Cluster si ho stáhne jen:
a) pokud ho nastavíš na **Public**: GitHub → profil → Packages →
   <balíček> → Package settings → **Make public** (pro školní projekt
   doporučené – cluster pak nepotřebuje žádný pull secret); nebo
b) přes pull secret `ghcr-pull` (docker-registry + PAT s `read:packages`) –
   viz komentář v `k8s/backend-deployment.yaml`.

## 5. Branch model

- `main` – stabilní základ (fáze 1). Doporučená ochrana na GitHubu:
  Settings → Branches → Add rule: vyžadovat PR + status checks (CI joby),
  zakázat force push.
- `feature/phase-2-commerce` – vývojová větev (fáze 2 + příprava nasazení).
- Příští práce: další větev `feature/<název>` z `main` (až bude `main`
  po sloučení aktuální) nebo pokračuj na stávající – domluv.
- **`git push` jen po tvém souhlasu** – pravidlo projektu.

## 6. Tag nové verze

```powershell
cd C:\Users\x\AI-Work\JinyProjekt\eshop-app
git tag -a v1.0.0 -m "Fáze 1+2 + produkční prepare"
git push origin v1.0.0        # až po souhlasu – spustí release.yml → GHCR
```
Pak v `k8s/kustomization.yaml` nastav `newTag: "1.0.0"` (ne `latest`).
Na GHCR tag vzniká BEZ prefixu `v` (`metadata-action` ho ořezává) – release
`v1.0.0` tedy vytvoří image tagy `1.0.0`, `1.0`, `latest`, `main`, `sha-*`.
(Provedeno 2026-12-20 – tag `v1.0.0` na `0e5d383`, oba image na GHCR ověřeny.)

## 7. Co MUSÍ zůstat mimo GitHub

- `.env` (v `.gitignore`) – nikdo ho nikdy nekomituje.
- `k8s/secret.example.yaml` – jen šablona s placeholdery `<...>`,
  skutečné hodnoty vznikají jen přes `kubectl`/`create-resources.ps1`.
- Hesla, PAT, tokeny – v repozitáři nikdy. Kdyby přece jen někam unikly:
  **okamžitě je rotuj** (vyměň) – historie Gitu je spolehlivě neodstraní.
- Kontrola tajemství před commitem (vždy):
```powershell
cd C:\Users\x\AI-Work\JinyProjekt\eshop-app
git grep -nI -E 'eyJ[A-Za-z0-9_-]{20,}|BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}' -- . ':(exclude)docs/original'
git ls-files .env
```
(prázdný výstup obou příkazů = čistý stav)
