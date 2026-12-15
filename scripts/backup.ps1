#Requires -Version 7.2
param([switch]$Trial, [ValidateRange(1024, 65535)][int]$Port)
. (Join-Path $PSScriptRoot 'pilot-data.ps1') -Trial:$Trial
if ($Port) { $pilotPort = $Port }
Assert-PilotConfiguration
Test-PilotApi
Wait-PilotConsumers

function Wait-ForEmptyQueues([switch]$Stopped) {
    $deadline = [DateTime]::UtcNow.AddSeconds(90)
    do {
        $queues = @(Get-PilotQueues)
        if ($queues.Count -ne 6) { throw 'Nieoczekiwany zestaw kolejek RabbitMQ.' }
        $busy = @($queues | Where-Object { $_.messages_ready -or $_.messages_unacknowledged })
        if ($busy.name -like '*.dead') { throw 'Sprawdź odrzucone wiadomości przed kopią.' }
        $pending = @(Get-PilotOutbox | Where-Object Pending -gt 0)
        if (-not $busy -and -not $pending) {
            if (-not $Stopped -or -not ($queues | Where-Object consumers -gt 0)) { return }
        }
        Start-Sleep -Seconds 2
    } while ([DateTime]::UtcNow -lt $deadline)
    throw 'Pozostały zdarzenia. Nie utworzono kompletnej kopii.'
}

$root = Join-Path $pilotRoot '.artifacts/backups'
if ($Trial) { $root = Join-Path $pilotRoot '.artifacts/trial/backups' }
$null = New-Item -ItemType Directory -Force -Path $root
$lock = [IO.File]::Open((Join-Path $root 'backup.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
try {
    $stamp = [DateTime]::UtcNow.ToString("yyyyMMdd-HHmmssfff'Z'")
    $directory = Join-Path $root $stamp
    $null = New-Item -ItemType Directory -Path $directory
    $manifest = [ordered]@{ format = 1; createdUtc = $stamp; databases = @{} }
    try {
        Invoke-PilotCompose stop -t 30 web orders-api inventory-api fulfillment-api
        Wait-ForEmptyQueues
        Invoke-PilotCompose stop -t 15 orders-worker inventory-worker fulfillment-worker
        Wait-ForEmptyQueues -Stopped
        foreach ($service in $pilotServices) {
            $file = Join-Path $directory "$service.dump"
            Copy-DatabaseArchive $service $file
            $manifest.databases[$service] = @{
                sha256 = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
                tables = @(Get-DatabaseFingerprint $service)
            }
        }
        $manifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $directory 'manifest.json') -Encoding utf8
        Write-Output "Kopia w $directory"
    } finally {
        Invoke-PilotCompose start --wait --wait-timeout 180
        Test-PilotApi
        Wait-PilotConsumers
    }
} finally {
    $lock.Dispose()
}
