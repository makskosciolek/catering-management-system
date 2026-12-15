#Requires -Version 7.2
param([switch]$Trial)
. (Join-Path $PSScriptRoot 'pilot-common.ps1') -Trial:$Trial

function Get-DatabaseFingerprint([string]$Service) {
    $tables = Invoke-PilotSql $Service "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
    if (-not $tables) { throw "Brak tabel w bazie $Service." }
    $queries = foreach ($table in $tables) {
        if ($table -notmatch '^[a-z0-9_]+$') { throw 'Nieoczekiwana nazwa tabeli.' }
        @"
SELECT '$table', count(*), encode(sha256(coalesce(string_agg(h, ''::bytea ORDER BY h), ''::bytea)), 'hex')
FROM (SELECT sha256(convert_to(to_jsonb(t)::text, 'UTF8')) AS h FROM public.$table t) rows;
"@
    }
    Invoke-PilotSql $Service ($queries -join "`n")
}

# Copy the binary archive directly between Docker and the file, without text conversion.
function Copy-DatabaseArchive([string]$Service, [string]$Path, [switch]$Restore) {
    $command = if ($Restore) {
        @('pg_restore', '--exit-on-error', '--single-transaction')
    } else {
        @('pg_dump', '--format=custom')
    }
    $process = [System.Diagnostics.Process]::new()
    $start = $process.StartInfo
    $start.FileName = (Get-Command docker -CommandType Application | Select-Object -First 1).Source
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardInput = [bool]$Restore
    $start.RedirectStandardOutput = -not $Restore
    $options = (Get-PilotArguments) + @('exec', '-T', 'postgres') + $command +
        @('--no-owner', '--no-acl', '-U', "catering_$Service", '-d', $Service)
    foreach ($option in $options) { $start.ArgumentList.Add($option) }
    $file = if ($Restore) {
        [IO.File]::OpenRead($Path)
    } else {
        [IO.File]::Open($Path, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
    }
    try {
        $null = $process.Start()
        if ($Restore) {
            try { $file.CopyTo($process.StandardInput.BaseStream) }
            finally { $process.StandardInput.Close() }
        } else {
            $process.StandardOutput.BaseStream.CopyTo($file)
        }
        $process.WaitForExit()
        if ($process.ExitCode) { throw "Błąd $($command[0]) dla bazy $Service." }
    } finally {
        $file.Dispose()
        $process.Dispose()
    }
}
