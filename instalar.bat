@echo off
rem ERP - instalacao: confere o Node, baixa as bibliotecas do backend e do front,
rem prepara o .env e cria o atalho "ERP" na area de trabalho. Pode rodar de novo quando quiser
rem (depois de um git pull, por exemplo): ele so atualiza o que mudou.
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title ERP - instalação

echo.
echo  ==============================================
echo    ERP - instalação
echo  ==============================================
echo.

rem 1) Node.js (18 ou mais novo)
where node >nul 2>nul
if errorlevel 1 (
  echo  [X] O Node.js não está instalado neste computador.
  echo      Instale a versão LTS em https://nodejs.org  e rode este arquivo de novo.
  echo      Ou, no PowerShell:  winget install OpenJS.NodeJS.LTS
  goto :erro
)
for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set NODE_MAIOR=%%v
if %NODE_MAIOR% LSS 18 (
  echo  [X] Node.js muito antigo. Precisa da versão 18 ou mais nova; instale a LTS em https://nodejs.org
  goto :erro
)
for /f %%v in ('node -v') do echo  [ok] Node.js %%v

rem 2) Bibliotecas do backend
echo.
echo  Instalando as bibliotecas do backend...
pushd Backend
call :instalar
if errorlevel 1 ( popd & goto :erro )
popd
echo  [ok] Backend

rem 3) Bibliotecas do front
echo.
echo  Instalando as bibliotecas do front...
pushd Front\App
call :instalar
if errorlevel 1 ( popd & goto :erro )
popd
echo  [ok] Front

rem 4) Configuracao e pastas que ficam fora do Git
echo.
if not exist "Backend\.env" (
  copy /y "Backend\.env.exemplo" "Backend\.env" >nul
  echo  [!] Criei o Backend\.env a partir do modelo. Abra e preencha as chaves
  echo      ^(Mercado Livre, certificado...^) antes de usar essas funções.
) else (
  echo  [ok] Backend\.env já existe ^(não mexi^)
)
if not exist "Backend\uploads" mkdir "Backend\uploads"
if not exist "Backend\certificado" mkdir "Backend\certificado"

rem 5) Atalho na area de trabalho
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$d=[Environment]::GetFolderPath('Desktop'); $s=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $d 'ERP.lnk'));" ^
  "$s.TargetPath='%~dp0iniciar.bat'; $s.WorkingDirectory='%~dp0'; $s.IconLocation='%SystemRoot%\System32\shell32.dll,43'; $s.Description='Liga o backend e o front do ERP'; $s.Save()" >nul 2>nul
if errorlevel 1 ( echo  [!] Não consegui criar o atalho; use o iniciar.bat desta pasta. ) else ( echo  [ok] Atalho "ERP" criado na área de trabalho )

echo.
echo  ==============================================
echo    Pronto. Para abrir o sistema: atalho "ERP"
echo    na área de trabalho ou iniciar.bat
echo  ==============================================
echo.
pause
exit /b 0

rem Instala as bibliotecas da pasta atual: npm ci (exatamente as versoes do package-lock);
rem se falhar (lock fora de dia, arquivo preso), tenta npm install.
:instalar
call npm ci --no-audit --no-fund
if not errorlevel 1 exit /b 0
echo  [!] npm ci falhou; tentando npm install...
call npm install --no-audit --no-fund
exit /b %errorlevel%

:erro
echo.
echo  A instalação parou. Leia a mensagem acima.
echo.
pause
exit /b 1
