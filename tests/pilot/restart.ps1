#Requires -Version 7.2
. (Join-Path $PSScriptRoot '../../scripts/pilot-data.ps1') -Trial
Assert-PilotConfiguration
Test-PilotApi
Wait-PilotConsumers

function Get-TrialData {
    foreach ($service in $pilotServices) { Get-DatabaseFingerprint $service }
}

$before = @(Get-TrialData)
$running = @(Invoke-PilotCompose ps --status running -q)
if ($running.Count -ne 9) { throw 'Wymagany działający komplet dziewięciu usług.' }
try {
    $timer = [Diagnostics.Stopwatch]::StartNew()
    Invoke-PilotCompose stop
    $timer.Stop()
    $states = docker inspect --format '{{.Name}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}}' @running
    if ($LASTEXITCODE) { throw 'Nie udało się potwierdzić kodów zakończenia.' }
    $states
    Write-Output "Czas zatrzymania w ms $($timer.ElapsedMilliseconds)"
} finally {
    Invoke-PilotCompose start --wait --wait-timeout 180
    Test-PilotApi
    Wait-PilotConsumers
}
$after = @(Get-TrialData)
if (Compare-Object $before $after -CaseSensitive) { throw 'Dane zmieniły się podczas restartu.' }
Write-Output "Zgodność $($after.Count) tabel po restarcie."
if ($states.Count -ne $running.Count -or ($states -notmatch ' exit=0 oom=false$')) {
    throw 'Co najmniej jedna usługa nie potwierdziła poprawnego zatrzymania.'
}
