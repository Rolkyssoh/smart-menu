@echo off
chcp 65001 >nul
title resto-qr - Lanceur
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  [ERREUR] Node.js n'est pas trouve.
  echo  Installe-le depuis https://nodejs.org (version LTS), puis relance ce fichier.
  echo.
  pause
  exit /b 1
)

where pnpm >nul 2>nul
if errorlevel 1 (
  echo.
  echo  [INFO] pnpm n'est pas trouve. Installation en cours...
  call npm i -g pnpm
)

if not exist "node_modules" (
  echo.
  echo  [INFO] Installation des dependances (premiere fois)...
  call pnpm install
)

:menu
echo.
echo  ============================================
echo    resto-qr  -  Lanceur d'applications
echo  ============================================
echo.
echo    1. Client       (http://localhost:5173)
echo    2. Restaurant   (http://localhost:5174)
echo    3. Admin        (http://localhost:5175)
echo    q. Quitter
echo.
set /p choix="Ton choix : "

if "%choix%"=="1" (
  start "" cmd /c "timeout /t 3 /nobreak >nul && start "" http://localhost:5173"
  pnpm dev:client
  goto menu
)
if "%choix%"=="2" (
  start "" cmd /c "timeout /t 3 /nobreak >nul && start "" http://localhost:5174"
  pnpm dev:restaurant
  goto menu
)
if "%choix%"=="3" (
  start "" cmd /c "timeout /t 3 /nobreak >nul && start "" http://localhost:5175"
  pnpm dev:admin
  goto menu
)
if /i "%choix%"=="q" exit /b 0

echo Choix invalide.
goto menu
