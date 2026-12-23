# stop-qa.ps1 - zastavi testovaci stack na VYHRAZENYCH portech 8011 (API)
# a 5183 (Web). Puvodni instance (8001/5173) nikdy netakne - porty jsou
# vyhrazeny jen pro testy. Overuje i nazev procesu, aby nedoslo k zamene.
# Jen 7-bit ASCII - viz poznamka k PS 5.1 v start-qa.ps1.
$ErrorActionPreference = "SilentlyContinue"

$spec = @(
  @{ port = 8011; names = @("python", "pythonw") },
  @{ port = 5183; names = @("node", "cmd", "npm", "conhost") }
)

foreach ($s in $spec) {
  $conns = Get-NetTCPConnection -LocalPort $s.port -State Listen -ErrorAction SilentlyContinue
  if (-not $conns) {
    Write-Host "Port $($s.port) nic neposloucha - nic k zastaveni." -ForegroundColor DarkGray
    continue
  }
  foreach ($pid_ in ($conns | Select-Object -ExpandProperty OwningProcess -Unique)) {
    $proc = Get-Process -Id $pid_ -ErrorAction SilentlyContinue
    if (-not $proc) { continue }
    if ($s.names -contains $proc.ProcessName) {
      Stop-Process -Id $pid_ -Force
      Write-Host "Zastaveno: $($proc.ProcessName) (PID $pid_) na portu $($s.port)" -ForegroundColor Green
    } else {
      Write-Host "Port $($s.port) obsazuje '$($proc.ProcessName)' (PID $pid_) - nedotykat se." -ForegroundColor Yellow
    }
  }
}

# ukklid PID souboru
$logs = Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) "artifacts\qa-v1.4.0\logs"
Remove-Item (Join-Path $logs "api.pid"), (Join-Path $logs "web.pid") -Force -ErrorAction SilentlyContinue
Write-Host "Hotovo." -ForegroundColor DarkGray
