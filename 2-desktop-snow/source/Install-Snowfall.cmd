@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install-Snowfall.ps1"
if errorlevel 1 pause
