#Requires -Version 7.2
param(
    [ValidateSet('start', 'stop', 'status', 'logs', 'demo', 'diagnostics')]
    [string]$Action = 'start',
    [switch]$Trial,
    [ValidateRange(1024, 65535)]
    [int]$Port
)
. (Join-Path $PSScriptRoot 'pilot-common.ps1') -Trial:$Trial
if ($Port) { $pilotPort = $Port }
if ($Action -eq 'start' -and -not (Test-Path -LiteralPath $pilotFile)) {
    $volumes = docker volume ls --filter "label=com.docker.compose.project=$pilotProject" --quiet
    if ($LASTEXITCODE) { throw 'Sprawdź, czy Docker jest uruchomiony.' }
    if ($volumes) { throw "Istnieją dane. Przywróć pierwotny plik $pilotFile." }
    . (Join-Path $PSScriptRoot 'environment.ps1')
    New-LocalEnvironmentFile -Path $pilotFile -Template (Join-Path $pilotRoot '.env.pilot.example')
    if ($Trial) { Add-Content -LiteralPath $pilotFile -Value "`nPILOT_IMAGE_PREFIX=cateringhub-trial" }
}
Assert-PilotConfiguration
switch ($Action) {
    'start' {
        Invoke-PilotCompose build orders-api web
        Invoke-PilotCompose up -d --wait --wait-timeout 180
        Test-PilotApi
        Wait-PilotConsumers
    }
    'demo' {
        Test-PilotApi
        foreach ($service in @('inventory', 'orders')) {
            Invoke-PilotCompose run --rm --no-deps -T -e DJANGO_DEBUG=true "$service-api" manage seed_demo
        }
    }
    'stop' { Invoke-PilotCompose stop }
    'status' { Invoke-PilotCompose ps --all }
    'diagnostics' {
        Test-PilotApi
        Get-PilotOutbox | Format-Table
        Get-PilotQueues | Format-Table
    }
    'logs' { Invoke-PilotCompose logs --tail 60 }
}
