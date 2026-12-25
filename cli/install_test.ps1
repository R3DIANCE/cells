# Tries install.ps1 with the archives in a folder: install, update, PATH, and a damaged download.
# It replaces the user's PATH, so it only runs on GitHub's throwaway machines.
param([Parameter(Mandatory)][string]$Dist)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'This test changes PATH and only runs on GitHub Actions.' }

Copy-Item "$PSScriptRoot\install.ps1" $Dist
$server = Start-Process python -ArgumentList '-m', 'http.server', '8123', '--bind', '127.0.0.1', '--directory', $Dist -WindowStyle Hidden -PassThru
try {
    Start-Sleep 3
    $env:CELLS_DOWNLOAD_URL = 'http://127.0.0.1:8123'
    $script = "$env:CELLS_DOWNLOAD_URL/install.ps1"
    $home_ = "$env:LOCALAPPDATA\Programs\cells"
    Set-ItemProperty HKCU:\Environment Path '%USERPROFILE%\bin' -Type ExpandString

    Invoke-RestMethod $script | Invoke-Expression
    if ((Get-Command cells).Source -ne "$home_\cells.exe") { throw 'cells is not on PATH' }
    cells --version
    if ($LASTEXITCODE) { throw 'cells does not run' }

    # Update while the program is in use.
    $lock = [IO.File]::Open("$home_\cells.exe", 'Open', 'Read', 'Read, Delete')
    try { Invoke-RestMethod $script | Invoke-Expression } finally { $lock.Dispose() }

    $path = (Get-Item HKCU:\Environment).GetValue('Path', '', 'DoNotExpandEnvironmentNames')
    if ($path -ne "%USERPROFILE%\bin;$home_") { throw "PATH is $path" }

    [IO.File]::AppendAllText((Join-Path (Resolve-Path $Dist) 'cells-windows-x86_64.zip'), 'x')
    $env:CELLS_INSTALL_DIR = "$env:RUNNER_TEMP\damaged"
    $refused = $false
    try { Invoke-RestMethod $script | Invoke-Expression } catch { Write-Host "refused: $_"; $refused = "$_" -match 'checksum' }
    if (-not $refused -or (Test-Path $env:CELLS_INSTALL_DIR)) { throw 'a damaged download was not refused' }
    Write-Host 'ok'
}
finally { Stop-Process $server.Id }
