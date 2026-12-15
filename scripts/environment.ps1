function New-LocalEnvironmentFile {
    param([Parameter(Mandatory)][string]$Path, [string]$Template = "$Path.example")
    if (Test-Path -LiteralPath $Path) { return }
    $content = Get-Content -LiteralPath $Template -Raw
    $content = [regex]::Replace($content, 'replace-with-(?:a|another)-random-(?:secret|password)', {
        [Convert]::ToHexString([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    })
    [System.IO.File]::WriteAllText($Path, $content, [System.Text.UTF8Encoding]::new($false))
}
