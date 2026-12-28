@echo off
title Bloody Feather
cd /d "%~dp0"
if not exist "server.mjs" (
  echo.
  echo  The game files are not next to this one.
  echo  Close this window, right-click the ZIP, choose "Extract All",
  echo  then open the new folder and double-click start-windows again.
  echo.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Bloody Feather needs Node.js, a free program. It is not installed yet.
  echo  I am opening the download page: get the LTS version, install it,
  echo  then double-click start-windows again.
  echo.
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)
:run
node server.mjs --open
if %errorlevel%==42 goto run
echo.
pause
