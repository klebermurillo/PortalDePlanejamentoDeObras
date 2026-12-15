@echo off
if not exist "%~dp0setup.ps1" (
  echo Extraia todo o conteudo do ZIP para uma pasta antes de instalar.
  echo Nao execute este arquivo diretamente pelo visualizador do ZIP.
  echo.
  pause
  exit /b 1
)
where.exe winget >nul 2>nul
if errorlevel 1 (
  echo O winget nao esta disponivel neste Windows.
  echo Abrindo a pagina oficial para instalar o Docker Desktop manualmente.
  echo Depois da instalacao, abra o Docker Desktop e execute iniciar-sigpo.cmd.
  echo.
  start "" "https://www.docker.com/products/docker-desktop/"
  pause
  exit /b 1
)

echo Instalando o Docker Desktop. O Windows pode solicitar permissao de administrador.
winget install --id Docker.DockerDesktop --exact --accept-package-agreements --accept-source-agreements
if errorlevel 1 (
  echo.
  echo A instalacao automatica do Docker Desktop falhou.
  echo Instale-o pela pagina oficial: https://www.docker.com/products/docker-desktop/
  echo Depois abra o Docker Desktop e execute iniciar-sigpo.cmd.
  pause
  exit /b 1
)

if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" (
  start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
) else (
  echo Abra o Docker Desktop pelo menu Iniciar.
)
echo.
echo Aguarde o Docker Desktop indicar que esta em execucao.
echo Se o Windows solicitar, reinicie o computador e conclua a configuracao do Docker Desktop.
echo Depois execute iniciar-sigpo.cmd para iniciar o SIGPO.
pause
