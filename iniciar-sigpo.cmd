@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1"
if errorlevel 1 (
  echo.
  echo Nao foi possivel iniciar o SIGPO. Verifique a mensagem acima.
  pause
  exit /b 1
)
echo.
pause
