# Installs or updates cells for the current user, without administrator rights:
#
#   irm https://r3diance.github.io/cells/install.ps1 | iex
#
# Optional, set before running:
#   $env:CELLS_VERSION      = "0.1.0"      a version other than the latest
#   $env:CELLS_INSTALL_DIR  = "D:\tools"   default: %LOCALAPPDATA%\Programs\cells
#   $env:CELLS_NO_PATH      = "1"          leave PATH alone
#   $env:CELLS_DOWNLOAD_URL = "https://.." another place that holds the zip and SHA256SUMS.txt
#
# To uninstall, delete that folder and take it out of your PATH.
# Runs in Windows PowerShell 5.1 and PowerShell 7. It never calls `exit`, which would close your window.

& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

    if ([Environment]::OSVersion.Platform -ne 'Win32NT') { throw 'This installer is for Windows. For Linux and macOS see https://r3diance.github.io/cells/cli' }
    if (-not [Environment]::Is64BitOperatingSystem) { throw 'cells needs 64-bit Windows.' }

    $releases = 'https://github.com/R3DIANCE/cells/releases'
    $from = if ($env:CELLS_DOWNLOAD_URL) { $env:CELLS_DOWNLOAD_URL.TrimEnd('/') }
        elseif ($env:CELLS_VERSION) { "$releases/download/cli-v$($env:CELLS_VERSION.TrimStart('v'))" }
        else { "$releases/latest/download" }
    $dir = if ($env:CELLS_INSTALL_DIR) { [IO.Path]::GetFullPath($env:CELLS_INSTALL_DIR) } else { Join-Path $env:LOCALAPPDATA 'Programs\cells' }
    $zip = 'cells-windows-x86_64.zip'

    $temp = Join-Path ([IO.Path]::GetTempPath()) "cells-$([guid]::NewGuid().ToString('N'))"
    New-Item -ItemType Directory $temp | Out-Null
    try {
        Write-Host "Downloading $from/$zip"
        foreach ($file in $zip, 'SHA256SUMS.txt') {
            Invoke-WebRequest "$from/$file" -OutFile (Join-Path $temp $file) -UseBasicParsing
        }
        $line = Get-Content (Join-Path $temp 'SHA256SUMS.txt') | Where-Object { ($_ -split '\s+')[1] -eq $zip }
        $actual = (Get-FileHash (Join-Path $temp $zip) -Algorithm SHA256).Hash
        if (-not $line -or ($line -split '\s+')[0] -ne $actual) { throw "The checksum of $zip is wrong. Nothing was installed." }

        Expand-Archive (Join-Path $temp $zip) (Join-Path $temp 'files')
        $version = & (Join-Path $temp 'files\cells.exe') --version
        if ($LASTEXITCODE -ne 0) { throw 'The downloaded cells.exe does not start. Nothing was installed. It may need the Microsoft Visual C++ runtime: https://aka.ms/vs/17/release/vc_redist.x64.exe' }

        New-Item -ItemType Directory $dir -Force | Out-Null
        $exe = Join-Path $dir 'cells.exe'
        Remove-Item (Join-Path $dir 'cells.*.old') -Force -ErrorAction SilentlyContinue
        # A running program can't be overwritten, but it can be renamed.
        if (Test-Path $exe) { Move-Item $exe (Join-Path $dir "cells.$([guid]::NewGuid().ToString('N')).old") }
        Copy-Item (Join-Path $temp 'files\*') $dir -Force
        Remove-Item (Join-Path $dir 'cells.*.old') -Force -ErrorAction SilentlyContinue
    }
    finally {
        Remove-Item $temp -Recurse -Force -ErrorAction SilentlyContinue
    }
    Write-Host "Installed cells $version to $exe" -ForegroundColor Green

    $has = { param($path) @($path -split ';' | ForEach-Object { [Environment]::ExpandEnvironmentVariables($_).Trim('"').TrimEnd('\') }) -contains $dir.TrimEnd('\') }
    if (-not $env:CELLS_NO_PATH) {
        # Read and written unexpanded, so entries such as %USERPROFILE%\bin stay as they are.
        $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
        try {
            $path = [string]$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
            if (-not (& $has $path)) {
                $key.SetValue('Path', ((@($path.TrimEnd(';'), $dir) | Where-Object { $_ }) -join ';'), 'ExpandString')
                # Clearing any variable this way tells running programs that the environment changed.
                [Environment]::SetEnvironmentVariable('CELLS_PATH_ADDED', $null, 'User')
                Write-Host 'Added it to your PATH. Other terminals that are already open need a restart.'
            }
        }
        finally { $key.Dispose() }
        if (-not (& $has $env:Path)) { $env:Path = "$($env:Path.TrimEnd(';'));$dir" }
    }

    foreach ($need in @(@('blood', 'https://blood-lang.org/'), @('git', 'https://git-scm.com/'))) {
        if (-not (Get-Command $need[0] -ErrorAction SilentlyContinue)) { Write-Host "cells also needs $($need[0]), which is not on your PATH: $($need[1])" -ForegroundColor Yellow }
    }
    Write-Host 'Try: cells search csv'
}
