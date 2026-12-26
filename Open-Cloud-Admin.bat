@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy\admin-tunnel.ps1"
if errorlevel 1 pause
