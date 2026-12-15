[CmdletBinding()]
param(
    [switch]$NoAutostart,
    [switch]$NoLaunch
)

$ErrorActionPreference = 'Stop'
$src = Join-Path $PSScriptRoot 'Snowfall.exe'
if (-not (Test-Path -LiteralPath $src)) {
    throw "Snowfall.exe was not found next to this script ($src)."
}

$destDir = Join-Path $env:LOCALAPPDATA 'Programs\Snowfall'
New-Item -ItemType Directory -Force -Path $destDir | Out-Null
$destExe = Join-Path $destDir 'Snowfall.exe'

# If Snowfall is already running, stop it so the copy can be refreshed.
$running = Get-Process -Name 'Snowfall' -ErrorAction SilentlyContinue
if ($running) {
    $running | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 500
}

Copy-Item -LiteralPath $src -Destination $destExe -Force

# Start Menu shortcut
$startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
New-Item -ItemType Directory -Force -Path $startMenu | Out-Null
$shortcutPath = Join-Path $startMenu 'Snowfall.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $destExe
$shortcut.WorkingDirectory = $destDir
$shortcut.Description = 'Snowfall - a little winter for your desktop'
$shortcut.IconLocation = "$destExe,0"
$shortcut.Save()

# Autostart entry (can also be toggled from the tray menu)
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
if ($NoAutostart) {
    Remove-ItemProperty -Path $runKey -Name 'Snowfall' -ErrorAction SilentlyContinue
} else {
    Set-ItemProperty -Path $runKey -Name 'Snowfall' -Value ('"' + $destExe + '"')
}

Write-Host ""
Write-Host "  Snowfall - December Edition is installed."
Write-Host "  Program:   $destExe"
Write-Host "  Shortcut:  $shortcutPath"
if ($NoAutostart) {
    Write-Host "  Autostart: not enabled (-NoAutostart)"
} else {
    Write-Host "  Autostart: On (toggle 'Start with Windows' in the tray menu any time)"
}
Write-Host "  Tray:      right-click the snowflake for More snow / Less snow / Exit"
Write-Host ""

if (-not $NoLaunch) {
    Start-Process -FilePath $destExe
}
