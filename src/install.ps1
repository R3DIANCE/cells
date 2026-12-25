# Installs or updates Blood for the current user and puts blood.exe on PATH, without administrator rights:
#
#   irm https://r3diance.github.io/cells/install.ps1 | iex
#
# It runs Blood's own installer, from the release it installs. That one checks the download against
# SHA256SUMS.txt, installs to %LOCALAPPDATA%\Programs\Blood and adds its bin folder to your PATH.
#
# For a version other than the latest, first set $env:BLOOD_VERSION = "0.0.23".
# To uninstall, run %LOCALAPPDATA%\Programs\Blood\uninstall.ps1.
# Runs in Windows PowerShell 5.1 and PowerShell 7. It never calls `exit`, which would close your window.

& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

    if ([Environment]::OSVersion.Platform -ne 'Win32NT') { throw 'This installer is for Windows. For other systems see https://blood-lang.org/' }

    $version = "$env:BLOOD_VERSION".TrimStart('v')
    if (-not $version) {
        # This address forwards to the latest release. Unlike GitHub's API it has no hourly limit.
        $response = (Invoke-WebRequest 'https://github.com/anomalyco/blood/releases/latest' -UseBasicParsing).BaseResponse
        $address = if ($response.PSObject.Properties['ResponseUri']) { $response.ResponseUri } else { $response.RequestMessage.RequestUri }
        $version = ($address.AbsolutePath -split '/')[-1].TrimStart('v')
    }
    if ($version -notmatch '^\d+\.\d+\.\d+[\w.+-]*$') { throw "'$version' is not a version of Blood." }

    $installer = Invoke-RestMethod "https://raw.githubusercontent.com/anomalyco/blood/v$version/tools/install/install.ps1"
    # As a script block it needs no change to the execution policy, and this window gets the new PATH too.
    & ([scriptblock]::Create($installer.TrimStart([char]0xFEFF))) -Version $version

    Write-Host ''
    Write-Host 'Try: blood --version' -ForegroundColor Green
}
