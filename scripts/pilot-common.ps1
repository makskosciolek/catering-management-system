#Requires -Version 7.2
param([switch]$Trial)
$ErrorActionPreference = 'Stop'
$pilotRoot = Split-Path $PSScriptRoot -Parent
$pilotFile = Join-Path $pilotRoot '.env.pilot'
$pilotCompose = Join-Path $pilotRoot 'compose.pilot.yaml'
$pilotServices = @('orders', 'inventory', 'fulfillment')
$pilotProject = 'cateringhub-pilot'
$pilotPort = 8080
if ($Trial) {
    $pilotFile = Join-Path $pilotRoot '.env.trial'
    $pilotProject = 'cateringhub-trial'
    $pilotPort = 8082
}

function Get-PilotArguments {
    @('compose', '--env-file', $pilotFile, '-f', $pilotCompose, '-p', $pilotProject)
}

function Invoke-PilotCompose {
    $previousPort = $env:PILOT_PORT
    try {
        $env:PILOT_PORT = "$pilotPort"
        $options = Get-PilotArguments
        & docker @options @args
        if ($LASTEXITCODE -ne 0) { throw "Docker Compose zakończył polecenie $($args[0]) błędem." }
    } finally {
        $env:PILOT_PORT = $previousPort
    }
}

function Assert-PilotConfiguration {
    if (-not (Test-Path -LiteralPath $pilotFile -PathType Leaf)) {
        throw "Brak pliku $pilotFile. Przywróć konfigurację zgodną z wolumenami."
    }
    if (Select-String -LiteralPath $pilotFile -Pattern 'replace-with-' -Quiet) {
        throw "W pliku $pilotFile zostały przykładowe wartości."
    }
    Invoke-PilotCompose config --quiet
}

function Test-PilotApi {
    $url = "http://127.0.0.1:$pilotPort"
    foreach ($service in $pilotServices) {
        $health = Invoke-RestMethod "$url/api/$service/v1/health/" -TimeoutSec 10
        if ($health.status -ne 'ok' -or $health.service -ne $service) {
            throw "Nieprawidłowa odpowiedź usługi $service."
        }
    }
    Write-Output "Trzy API odpowiadają pod adresem $url"
}

function Get-PilotQueues {
    $result = Invoke-PilotCompose exec -T rabbitmq rabbitmqctl -q list_queues -p cateringhub name messages_ready messages_unacknowledged consumers --formatter json
    ConvertFrom-Json -InputObject ($result -join "`n")
}

function Wait-PilotConsumers {
    $expected = @('cateringhub.inventory.events', 'cateringhub.orders.stock', 'cateringhub.fulfillment.events')
    $deadline = [DateTime]::UtcNow.AddSeconds(60)
    do {
        $queues = @(Get-PilotQueues)
        $active = @($queues | Where-Object { $_.name -in $expected -and $_.consumers -gt 0 })
        if ($active.Count -eq $expected.Count) { return }
        Start-Sleep -Seconds 2
    } while ([DateTime]::UtcNow -lt $deadline)
    throw 'Brakuje odbiorców zdarzeń. Sprawdź logi procesów worker.'
}

function Invoke-PilotSql([string]$Service, [string]$Sql) {
    Invoke-PilotCompose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U "catering_$Service" -d $Service -Atc $Sql
}

function Get-PilotOutbox {
    $tables = @{ orders = 'sales'; inventory = 'stock'; fulfillment = 'operations' }
    foreach ($service in $pilotServices) {
        $table = $tables[$service] + '_outboxevent'
        $count = Invoke-PilotSql $service "SELECT count(*) FROM $table WHERE published_at IS NULL"
        [PSCustomObject]@{ Service = $service; Pending = [int]$count }
    }
}
