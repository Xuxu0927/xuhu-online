@echo off
cd /d "%~dp0"
if not exist ".venv-local\Scripts\python.exe" (
  echo Please run Start-Local.bat to prepare Python first.
  pause
  exit /b 1
)
".venv-local\Scripts\python.exe" scripts\deploy-cloud.py
if errorlevel 1 echo Deployment failed. Read the message above before retrying.
pause
