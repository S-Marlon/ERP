@echo off
rem ERP - liga o backend (porta 3001) e o front (porta 5173), cada um na sua janela,
rem e abre o sistema no navegador quando o front responder. Para desligar: parar.bat
rem (ou feche as duas janelas).
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title ERP

if not exist "Backend\node_modules" goto :semInstalar
if not exist "Front\App\node_modules" goto :semInstalar

call :ligado 3001
if errorlevel 1 (
  start "ERP - backend (não feche)" /d "%~dp0Backend" cmd /k "npm run dev"
) else (
  echo  Backend já está ligado.
)

call :ligado 5173
if errorlevel 1 (
  start "ERP - front (não feche)" /d "%~dp0Front\App" cmd /k "npm run dev"
) else (
  echo  Front já está ligado.
)

echo  Esperando o sistema subir...
powershell -NoProfile -Command ^
  "for($i=0;$i -lt 90;$i++){ try{ (New-Object Net.Sockets.TcpClient('localhost',5173)).Close(); exit 0 } catch { Start-Sleep 1 } }; exit 1"
if errorlevel 1 (
  echo  O front não respondeu em 90 segundos. Veja a janela "ERP - front".
  pause
  exit /b 1
)
start "" http://localhost:5173/
exit /b 0

rem Devolve 0 se ha programa escutando na porta %1.
:ligado
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort %1 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
exit /b %errorlevel%

:semInstalar
echo.
echo  As bibliotecas ainda não foram instaladas. Rode primeiro o instalar.bat
echo.
pause
exit /b 1
