@echo off
setlocal
cd /d "%~dp0"

if not exist "node_modules" (
  echo Instalando dependencias...
  call npm install
  if errorlevel 1 (
    echo.
    echo ERRO ao instalar as dependencias. Verifique se o Node.js esta instalado e
    echo disponivel no PATH ^(comando "npm"^).
    goto :erro
  )
)

rem Abre o navegador so depois de alguns segundos, dando tempo do servidor subir
rem (evita a pagina de erro "nao foi possivel acessar este site").
start /min "" cmd /c "timeout /t 3 >nul & start http://localhost:5174"

call npm run dev
if errorlevel 1 (
  echo.
  echo ERRO ao iniciar o servidor. Se a mensagem acima mencionar a porta 5174 ja em
  echo uso, feche qualquer outra instancia da ferramenta que esteja rodando e tente
  echo novamente.
  goto :erro
)

echo.
echo Servidor encerrado.
pause
exit /b 0

:erro
echo.
pause
exit /b 1
