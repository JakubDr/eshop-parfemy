# run-qa.ps1 - orchestrace testu: priprava DB -> stack -> Playwright -> (volitelne stop).
# Pouze pro izolovane lokalni prostredi; zalohy/produkce nesahaji (hlidano
# prepare-qa-db.py i helpers/env.ts). ASCII jen - viz poznamka k PS 5.1.
param(
  [string]$Grep = "",
  [string]$Project = "",
  [switch]$NoPrepare,
  [switch]$Stop
)
$ErrorActionPreference = "Stop"

$Qa    = Split-Path -Parent $PSScriptRoot            # .../eshop-app/qa
$Root  = Split-Path -Parent $Qa                      # .../eshop-app
$Py    = Join-Path $Root "backend\.venv\Scripts\python.exe"

# 1) priprava syntetiske QA DB (idempotentni)
if (-not $NoPrepare) {
  Write-Host "[1/3] Priprava QA databaze qa_v140_e2e ..." -ForegroundColor Cyan
  & $Py (Join-Path $Qa "scripts\prepare-qa-db.py")
  if ($LASTEXITCODE -ne 0) { throw "Priprava QA DB selhala (kod $LASTEXITCODE)." }
} else {
  Write-Host "[1/3] Priprava DB preskocena (-NoPrepare)." -ForegroundColor DarkGray
}

# 2) testovaci stack
Write-Host "[2/3] Overeni/nastartovani testovaciho stacku ..." -ForegroundColor Cyan
& (Join-Path $Qa "scripts\start-qa.ps1")

# 3) Playwright
Write-Host "[3/3] Spoustim Playwright ..." -ForegroundColor Cyan
$code = 0
Push-Location $Qa
try {
  $argsList = @("playwright", "test")
  if ($Project) { $argsList += "--project=$Project" }
  if ($Grep)    { $argsList += "--grep",$Grep }
  & npx.cmd $argsList
  $code = $LASTEXITCODE
} finally {
  Pop-Location
  if ($Stop) { & (Join-Path $Qa "scripts\stop-qa.ps1") }
}
if ($code -ne 0) { throw "Playwright skoncil s kodem $code." }
Write-Host "Testy probehly - artefakty v artifacts\qa-v1.4.0" -ForegroundColor Green
