# start-qa.ps1 - nastartuje IZOLOVANY testovaci stack pro VELORA (faze 8C).
# API: uvicorn na 127.0.0.1:8011 (DB qa_v140_e2e), Web: Vite na localhost:5183.
# Pridane instance; puvodni 8001/5173 zustavaji nedotcene. Heslo se nevypisuje.
# DULEZITE: soubor zamerne obsahuje jen 7-bit ASCII, aby ho PowerShell 5.1
# (dekodujici .ps1 jako ANSI/CP1250) neprecesil spatne pri diakritice.
$ErrorActionPreference = "Stop"

$Root    = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)   # .../eshop-app
$Qa      = Join-Path $Root "qa"
$Art     = Join-Path $Root "artifacts\qa-v1.4.0"
$Logs    = Join-Path $Art "logs"
$ApiPort = 8011
$WebPort = 5183
$DbName  = "qa_v140_e2e"

if ($DbName -notlike "qa_v140*") { throw "Ocekavana jen testovaci DB qa_v140*." }
New-Item -ItemType Directory -Force -Path $Logs | Out-Null

function Test-Port($port) {
  $c = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  return $null -ne $c
}

function Test-Health($url) {
  try {
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
    return $r.StatusCode -eq 200
  } catch { return $false }
}

# --- API (uvicorn) -----------------------------------------------------------
$api = $null
if (Test-Port $ApiPort) {
  if (-not (Test-Health "http://127.0.0.1:$ApiPort/api/health")) {
    throw "Port $ApiPort je obsazeny cizim procesem - testovaci API nemuze nastartovat."
  }
  Write-Host "API jiz bezi na $ApiPort - znovu nespoustime." -ForegroundColor DarkGray
} else {
  $env:DB_HOST = "127.0.0.1"; $env:DB_PORT = "13306"; $env:DB_NAME = $DbName
  $env:DB_USER = "root";      $env:DB_PASSWORD = ""
  $env:CORS_ORIGINS = "http://localhost:$WebPort,http://127.0.0.1:$WebPort"
  $env:JWT_SECRET = ""   # zamerne prazdne - app pouzije docasny klic (jen pro testy)
  $api = Start-Process -FilePath (Join-Path $Root "backend\.venv\Scripts\python.exe") `
    -ArgumentList "-m","uvicorn","app.main:app","--host","127.0.0.1","--port",$ApiPort `
    -WorkingDirectory (Join-Path $Root "backend") -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput (Join-Path $Logs "api.out.log") `
    -RedirectStandardError   (Join-Path $Logs "api.err.log")
}

# --- Web (Vite) --------------------------------------------------------------
$web = $null
if (Test-Port $WebPort) {
  Write-Host "Port $WebPort uz nekdo pouziva - pokud to neni nase Vite, uvolnete ho." -ForegroundColor DarkGray
} else {
  $env:VITE_API_PROXY = "http://127.0.0.1:$ApiPort"
  $web = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "run","dev","--","--port",$WebPort,"--strictPort" `
    -WorkingDirectory (Join-Path $Root "frontend") -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput (Join-Path $Logs "web.out.log") `
    -RedirectStandardError   (Join-Path $Logs "web.err.log")
}

# --- Pockat na obe sluzby (az 60 s) ------------------------------------------
$deadline = (Get-Date).AddSeconds(60)
while (-not (Test-Health "http://127.0.0.1:$ApiPort/api/health")) {
  if ((Get-Date) -gt $deadline) { throw "API na $ApiPort nestartoval do 60 s - viz logs\api.err.log" }
  Start-Sleep -Milliseconds 700
}
while (-not (Test-Health "http://localhost:$WebPort/")) {
  if ((Get-Date) -gt $deadline) { throw "Web na $WebPort nestartoval do 60 s - viz logs\web.err.log" }
  Start-Sleep -Milliseconds 700
}

if ($api) { Set-Content -Path (Join-Path $Logs "api.pid") -Value $api.Id -Encoding ASCII }
if ($web) { Set-Content -Path (Join-Path $Logs "web.pid") -Value $web.Id -Encoding ASCII }
Write-Host "Testovaci stack bezi: API http://127.0.0.1:$ApiPort | Web http://localhost:$WebPort | DB $DbName" -ForegroundColor Green
