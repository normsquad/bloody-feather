@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js LTS from https://nodejs.org first. & pause & exit /b 1)
call npm install || (pause & exit /b 1)
node build.mjs win32
echo.
echo The game is in desktop\dist\Bloody Feather-win32-x64
pause
