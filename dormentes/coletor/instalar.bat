@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  ===============================================================
echo   Instalacao do coletor - Painel de Despesas de Dormentes/PE
echo  ===============================================================
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo  O Node.js nao esta instalado neste computador.
  echo  Instale a versao LTS em https://nodejs.org
  echo  ^(ou abra o Prompt de Comando e rode: winget install OpenJS.NodeJS.LTS^)
  echo  Depois feche esta janela e de duplo clique de novo em instalar.bat.
  echo.
  pause
  exit /b 1
)
echo  Passo 1 de 3 - Token do GitHub
echo  Cole aqui o token do GitHub (veja o LEIA-ME.txt de como criar).
echo  Ele fica guardado SO neste computador, no arquivo config.json.
echo  Nao envie o token para ninguem, nem no chat.
echo.
set /p TOKEN=  Token:
if "%TOKEN%"=="" (
  echo  Nenhum token informado. Instalacao cancelada.
  pause
  exit /b 1
)
> config.json echo {"token": "%TOKEN%", "repo": "oliveirajonathansantoss-rgb/painel-despesas-araripina"}
set TOKEN=
echo.
echo  Passo 2 de 3 - Primeira coleta (ano atual e ano anterior). Pode levar alguns minutos...
node coletar.mjs --com-ano-anterior
if errorlevel 1 (
  echo.
  echo  A primeira coleta deu erro. Veja a mensagem acima e o arquivo coleta.log.
  echo  Corrija e rode instalar.bat de novo.
  pause
  exit /b 1
)
echo.
echo  Passo 3 de 3 - Agendando a coleta automatica todo dia as 07:13 e as 13:13...
schtasks /create /tn "Painel Dormentes - coleta manha" /tr "\"%~dp0coletar.bat\"" /sc daily /st 07:13 /f >nul
schtasks /create /tn "Painel Dormentes - coleta tarde" /tr "\"%~dp0coletar.bat\"" /sc daily /st 13:13 /f >nul
if errorlevel 1 (
  echo  Nao foi possivel criar o agendamento. Tente clicar com o botao direito em instalar.bat
  echo  e escolher "Executar como administrador".
) else (
  echo  Agendado. O computador precisa estar ligado e com internet nesses horarios.
)
echo.
echo  Pronto! O painel mostra os dados em 1 ou 2 minutos:
echo  https://oliveirajonathansantoss-rgb.github.io/painel-despesas-araripina/dormentes/
echo.
pause
