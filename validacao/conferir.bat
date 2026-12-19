@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  Conferencia dos totais do painel com a API do Portal da Transparencia
echo  ---------------------------------------------------------------------
where node >nul 2>nul
if errorlevel 1 (
  echo  O Node.js nao esta instalado neste computador.
  echo  Instale a versao LTS em https://nodejs.org  ^(ou rode: winget install OpenJS.NodeJS.LTS^)
  echo  Depois feche esta janela e de duplo clique de novo em conferir.bat.
  echo.
  pause
  exit /b 1
)
set /p ANO=Ano (Enter = ano atual):
set /p MES=Mes final, 1 a 12 (Enter = mes atual):
node validar.mjs %ANO% %MES%
echo.
echo  O resultado tambem foi salvo em resultado-validacao.txt, nesta pasta.
pause
