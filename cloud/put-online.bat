@echo off
title Put the Bloody Feather server online
cd /d "%~dp0"
where node >nul 2>nul && goto go
echo This needs Node.js, a free program. Shall I install it now?
choice /c YN /m "Install Node.js"
if errorlevel 2 goto byhand
winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
if errorlevel 1 goto byhand
echo.
echo Node.js is installed. Close this window and start put-online.bat again.
pause
exit /b 0
:byhand
echo Get Node.js from https://nodejs.org (the LTS button), then start put-online.bat again.
pause
exit /b 1
:go
node put-online.mjs
pause
