@echo off
if not exist "%~dp0setup.ps1" (
  echo O arquivo setup.ps1 nao foi encontrado nesta pasta.
  echo Extraia todo o conteudo do ZIP para uma pasta e execute iniciar-sigpo.cmd novamente.
  echo Nao execute o arquivo diretamente pelo visualizador do ZIP.
  echo.
  pause
  exit /b 1
)
where.exe docker >nul 2>nul
if errorlevel 1 (
  echo Docker nao encontrado. Execute instalar-sigpo.cmd primeiro.
  echo.
  pause
  exit /b 1
)
docker compose version >nul 2>nul
if errorlevel 1 (
  echo O Docker Compose v2 nao esta disponivel.
  echo Execute instalar-sigpo.cmd ou atualize o Docker Desktop.
  echo.
  pause
  exit /b 1
)
docker info >nul 2>nul
if errorlevel 1 (
  echo O Docker esta instalado, mas o mecanismo nao esta em execucao.
  echo Abra o Docker Desktop, aguarde ele indicar que esta em execucao e tente novamente.
  echo.
  pause
  exit /b 1
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1"
if errorlevel 1 (
  echo.
  echo Nao foi possivel iniciar o SIGPO. Verifique a mensagem acima.
  pause
  exit /b 1
)
echo.
pause
