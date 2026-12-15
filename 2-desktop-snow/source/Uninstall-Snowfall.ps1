[CmdletBinding()]
param()

$ErrorActionPreference = 'SilentlyContinue'

Get-Process -Name 'Snowfall' | Stop-Process -Force
Start-Sleep -Milliseconds 600

$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
Remove-ItemProperty -Path $runKey -Name 'Snowfall'

$shortcutPath = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Snowfall.lnk'
Remove-Item -LiteralPath $shortcutPath -Force

$destDir = Join-Path $env:LOCALAPPDATA 'Programs\Snowfall'
Remove-Item -LiteralPath $destDir -Recurse -Force
if (Test-Path -LiteralPath $destDir) {
    Start-Sleep -Milliseconds 500
    Remove-Item -LiteralPath $destDir -Recurse -Force
}

# Saved snow level and advent history
$configDir = Join-Path $env:APPDATA 'Snowfall'
Remove-Item -LiteralPath $configDir -Recurse -Force

Write-Host ""
if (Test-Path -LiteralPath $destDir) {
    Write-Host "  Snowfall could not be fully removed from $destDir (still running?)."
} else {
    Write-Host "  Snowfall has been uninstalled. See you next December!"
}
Write-Host ""
