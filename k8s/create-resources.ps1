# =============================================================================
# Priprava prostredi PRED aplikaci manifestu (kubectl apply -k k8s):
#   1) jmenovy prostor `eshop` (pokud jeste neexistuje)
#   2) ConfigMap `db-initdb` se skolnim dumpem (pro inicializaci MySQL)
#   3) Secret `eshop-secrets` (DB_PASSWORD, MYSQL_ROOT_PASSWORD, JWT_SECRET_KEY)
#
# Pouziti (z korene repozitare, prihlaseno ke skolnimu clusteru):
#   .\k8s\create-resources.ps1
#   .\k8s\create-resources.ps1 -Namespace jiny-prostor -KubeContext skolni-kontext
#
# Hesla se zadavaji interaktivne (skryte); JWT klic je nabizen nahodne.
# Skript nic neuklada na disk. Komentare jsou bez diakritiky – kvoli
# starsi Windows PowerShell 5.1 (kodovani); funkce to neovlivnuje.
# =============================================================================
param(
    [string]$Namespace = "eshop",
    [string]$KubeContext = ""
)

$ErrorActionPreference = "Stop"

# dump je pod korenem repozitare (k8s/ je jen pod nim)
$repoRoot = Split-Path -Parent $PSScriptRoot
$dump = Join-Path $repoRoot "db\initdb\01-eshop_parfemy.sql"
if (-not (Test-Path $dump)) { throw "Nenalezen dump: $dump" }

if ($KubeContext) {
    Write-Host "=== prepinal kontext: $KubeContext ===" -ForegroundColor Cyan
    kubectl config use-context $KubeContext
    if ($LASTEXITCODE -ne 0) { throw "Nepodarelo se prepnout kontext (zkontroluj nazev kontextu)" }
}

function Convert-SecureToPlain($secureString) {
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureString)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

# -----------------------------------------------------------------------------
# 1) jmenovy prostor (kubectl get pouziva stderr pri chybe – tlumime ji)
# -----------------------------------------------------------------------------
Write-Host "=== 1) jmenovy prostor $Namespace ===" -ForegroundColor Cyan
$prev = $ErrorActionPreference
$ErrorActionPreference = "Continue"
kubectl get namespace $Namespace 2>$null | Out-Null
$exists = ($LASTEXITCODE -eq 0)
$ErrorActionPreference = $prev
if (-not $exists) {
    kubectl create namespace $Namespace
    if ($LASTEXITCODE -ne 0) { throw "kubectl create namespace selhalo" }
}

# -----------------------------------------------------------------------------
# 2) ConfigMap db-initdb (dump se muze opakovane vytvorit – pomoci `apply`)
# -----------------------------------------------------------------------------
Write-Host "=== 2) ConfigMap db-initdb (skolni dump) ===" -ForegroundColor Cyan
kubectl -n $Namespace create configmap db-initdb `
    --from-file="01-eshop_parfemy.sql=$dump" `
    --dry-run=client -o yaml | kubectl apply -f -
if ($LASTEXITCODE -ne 0) { throw "ConfigMap db-initdb se nepodarelo vytvorit" }

# -----------------------------------------------------------------------------
# 3) Secret eshop-secrets (hesla skryte, JWT nabidnuto vygenerovat)
#    Pozn.: --from-literal je kratkodobene v seznamu procesu – to je pri
#    jednorazovem behu akceptovatelne; trvale hodnoty zustavaji jen v clusteru.
# -----------------------------------------------------------------------------
Write-Host "=== 3) Secret eshop-secrets (hesla se zadavaji skryte) ===" -ForegroundColor Cyan
$dbPass = Read-Host "Heslo aplikacniho uctu eshop_app (DB_PASSWORD)" -AsSecureString
$rootPass = Read-Host "Root heslo MySQL (MYSQL_ROOT_PASSWORD)" -AsSecureString
$jwtIn = Read-Host "JWT_SECRET_KEY (prazdny Enter = vygenerovat nahodne)" -AsSecureString

$jwtPlain = Convert-SecureToPlain $jwtIn
if ([string]::IsNullOrWhiteSpace($jwtPlain)) {
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $bytes = New-Object byte[] 48
        $rng.GetBytes($bytes)
        $jwtPlain = [Convert]::ToBase64String($bytes)
    } finally { $rng.Dispose() }
    Write-Host "JWT_SECRET_KEY vygenerovan – uloz si ho do bezpecneho uloziste!" -ForegroundColor Yellow
}

$literalArgs = @(
    "-n", $Namespace, "create", "secret", "generic", "eshop-secrets",
    "--from-literal=DB_PASSWORD=$(Convert-SecureToPlain $dbPass)",
    "--from-literal=MYSQL_ROOT_PASSWORD=$(Convert-SecureToPlain $rootPass)",
    "--from-literal=JWT_SECRET_KEY=$jwtPlain",
    "--dry-run=client", "-o", "yaml"
)
# pipe: kubectl create --dry-run ... | kubectl apply -f -
$yaml = kubectl @literalArgs
if ($LASTEXITCODE -ne 0) { throw "kubectl create secret selhalo" }
$yaml | kubectl apply -f -
if ($LASTEXITCODE -ne 0) { throw "kubectl apply secretu selhalo" }

Write-Host ""
Write-Host "Hotovo. Pak uz staci:" -ForegroundColor Green
Write-Host "  kubectl apply -k k8s"
Write-Host "  kubectl -n $Namespace wait pod/db-0 --for=condition=ready --timeout=10m"
Write-Host "  kubectl -n $Namespace wait job/migrate --for=condition=complete --timeout=10m"
