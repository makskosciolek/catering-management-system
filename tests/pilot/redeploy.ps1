#Requires -Version 7.2
param([Parameter(Mandatory)][string]$BackupPath)

. (Join-Path $PSScriptRoot '../../scripts/pilot-data.ps1') -Trial
Assert-PilotConfiguration
if ($env:PILOT_IMAGE_PREFIX) { throw 'Usuń nadpisanie PILOT_IMAGE_PREFIX przed próbą.' }
$images = @(Invoke-PilotCompose config --images)
if ('cateringhub-trial-backend:local' -notin $images -or 'cateringhub-trial-web:local' -notin $images) {
    throw 'Do testu potrzebne są osobne obrazy instalacji próbnej.'
}
if ((Invoke-PilotCompose port web 8080) -ne '127.0.0.1:8082') {
    throw 'Wymagana instalacja próbna na porcie 8082.'
}

$directory = (Resolve-Path -LiteralPath $BackupPath).Path
$manifest = Get-Content -Raw -LiteralPath (Join-Path $directory 'manifest.json') | ConvertFrom-Json
if ($manifest.format -ne 1) { throw 'Nieznany format kopii.' }
foreach ($service in $pilotServices) {
    $file = Join-Path $directory "$service.dump"
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $manifest.databases.$service.sha256) {
        throw "Kopia bazy $service nie zgadza się z manifestem."
    }
}

function Get-TrialImage([string]$Service) {
    $container = Invoke-PilotCompose ps -q $Service
    if (-not $container) { throw "Nie działa $Service." }
    $id = docker inspect --format '{{.Image}}' $container
    if ($LASTEXITCODE -or -not $id) { throw "Brak identyfikatora obrazu dla $Service." }
    $id
}

function Get-WebContent([string]$Image) {
    # Two manifest lists may differ only in build metadata.
    $content = docker image inspect --format '{{json .RootFS.Layers}} {{json .Config}}' $Image
    if ($LASTEXITCODE -or -not $content) { throw 'Błąd odczytu warstw i konfiguracji web.' }
    $content
}

function Assert-TrialVersion([string]$Label, [string]$Backend, [string]$Web) {
    Test-PilotApi
    Wait-PilotConsumers
    $count = 0
    foreach ($service in $pilotServices) {
        foreach ($kind in 'api', 'worker') {
            if ((Get-TrialImage "$service-$kind") -ne $Backend) {
                throw "Nieoczekiwany obraz $service-$kind."
            }
        }
        $tables = @(Get-DatabaseFingerprint $service)
        if (Compare-Object @($manifest.databases.$service.tables) $tables -CaseSensitive) {
            throw "Dane bazy $service różnią się od kopii."
        }
        $count += $tables.Count
    }
    if ((Get-WebContent (Get-TrialImage web)) -cne (Get-WebContent $Web)) {
        throw 'Nieoczekiwana zawartość obrazu web.'
    }
    Write-Output "$Label. Sprawdzono obrazy siedmiu usług i zgodność $count tabel. Backend $Backend"
}

$oldBackend = Get-TrialImage orders-api
$oldWeb = Get-TrialImage web
Assert-TrialVersion 'Przed zmianą' $oldBackend $oldWeb
$prefix = 'cateringhub-trial-' + [Guid]::NewGuid().ToString('N').Substring(0, 12)
docker image tag $oldBackend "$prefix-backend:local"
if ($LASTEXITCODE) { throw 'Błąd zapisu poprzedniego obrazu backendu.' }
docker image tag $oldWeb "$prefix-web:local"
if ($LASTEXITCODE) { throw 'Błąd zapisu poprzedniego obrazu web.' }
Write-Output "Prefiks zachowanych obrazów $prefix"

& (Join-Path $pilotRoot 'scripts/pilot.ps1') start -Trial
$newBackend = docker image inspect --format '{{.Id}}' cateringhub-trial-backend:local
if ($LASTEXITCODE) { throw 'Nie odczytano nowego obrazu backendu.' }
$newWeb = 'cateringhub-trial-web:local'
if ($newBackend -eq $oldBackend) { throw 'Do porównania potrzebna jest inna wersja backendu.' }
Assert-TrialVersion 'Po aktualizacji' $newBackend $newWeb
try {
    $env:PILOT_IMAGE_PREFIX = $prefix
    Invoke-PilotCompose up -d --no-build --wait --wait-timeout 180
    Assert-TrialVersion 'Po wycofaniu' $oldBackend $oldWeb
} finally {
    $env:PILOT_IMAGE_PREFIX = $null
    Invoke-PilotCompose up -d --no-build --wait --wait-timeout 180
    Assert-TrialVersion 'Po ponownym wdrożeniu' $newBackend $newWeb
}
