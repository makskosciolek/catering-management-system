#Requires -Version 7.2
param(
    [Parameter(Mandatory)][string]$BackupPath,
    [switch]$Trial,
    [ValidateRange(1024, 65535)][int]$Port = 8081
)
. (Join-Path $PSScriptRoot 'pilot-data.ps1') -Trial:$Trial
$pilotProject = 'cateringhub-restore-' + [Guid]::NewGuid().ToString('N').Substring(0, 12)
$pilotPort = $Port
$directory = (Resolve-Path -LiteralPath $BackupPath).Path
$manifest = Get-Content -Raw -LiteralPath (Join-Path $directory 'manifest.json') | ConvertFrom-Json
if ($manifest.format -ne 1) { throw 'Nieznany format kopii.' }
foreach ($service in $pilotServices) {
    $expected = $manifest.databases.$service
    $file = Join-Path $directory "$service.dump"
    if (-not $expected.tables -or (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $expected.sha256) {
        throw "Niekompletna lub uszkodzona kopia bazy $service."
    }
}

Assert-PilotConfiguration
$listeners = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
if ($listeners.Port -contains $Port) { throw "Port $Port jest zajęty. Wybierz inny port." }
$volumes = docker volume ls --filter "name=$pilotProject" --quiet
if ($LASTEXITCODE -or $volumes) { throw 'Nie potwierdzono pustego miejsca na wolumeny.' }
$containers = docker ps --all --filter "label=com.docker.compose.project=$pilotProject" --quiet
if ($LASTEXITCODE -or $containers) { throw 'Nie potwierdzono nowego projektu Compose.' }

function Assert-RestoredData {
    foreach ($service in $pilotServices) {
        $current = @(Get-DatabaseFingerprint $service)
        if (Compare-Object @($manifest.databases.$service.tables) $current -CaseSensitive) {
            throw "Zawartość tabel bazy $service różni się od kopii."
        }
        Write-Output "Potwierdzono zgodność $($current.Count) tabel bazy $service."
    }
}

Write-Output "Projekt odtworzeniowy $pilotProject"
Write-Output "Zatrzymanie poleceniem docker compose --env-file $(Split-Path $pilotFile -Leaf) -f compose.pilot.yaml -p $pilotProject stop"
try {
    Invoke-PilotCompose up -d --wait --wait-timeout 180 postgres rabbitmq
    foreach ($service in $pilotServices) {
        Copy-DatabaseArchive $service (Join-Path $directory "$service.dump") -Restore
    }
    Assert-RestoredData
    Invoke-PilotCompose up -d --no-build --wait --wait-timeout 180
    Test-PilotApi
    Wait-PilotConsumers
    Assert-RestoredData
} catch {
    Invoke-PilotCompose stop
    throw
}
