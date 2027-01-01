@echo off
setlocal
cd /d "%~dp0"
title Vitafolio - NO CIERRE ESTA VENTANA MIENTRAS TRABAJA
set NODE_ENV=production
set PORT=5173

echo ==============================================================
echo   Vitafolio
echo ==============================================================
echo.

where node >nul 2>nul
if errorlevel 1 goto NONODE

if exist "dist\index.html" goto TIENEDIST
echo [ERROR] Falta la carpeta "dist". Vuelva a copiar Vitafolio completo.
pause
exit /b 1

:TIENEDIST
if exist "ai-core.mjs" goto COMPLETO
echo [ERROR] Falta el archivo "ai-core.mjs". Vuelva a copiar Vitafolio completo.
pause
exit /b 1

:COMPLETO
echo Iniciando. El navegador se abrira solo en http://localhost:%PORT%
echo Sus pacientes se guardan en el navegador y, si conecta Google Drive, en su Drive.
echo Para cerrar: cierre el navegador y luego esta ventana negra.
echo.
start "" /b cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:%PORT%"
node server.mjs
echo.
echo El programa se detuvo. Si no lo cerro usted, saque una foto de este mensaje.
pause
exit /b 1

:NONODE
echo [ERROR] No se encontro Node.js en esta computadora.
echo Instale la version LTS desde https://nodejs.org y vuelva a abrir este archivo.
pause
exit /b 1
