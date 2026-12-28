@echo off
rem Needs steamcmd.exe (from the Steamworks SDK, tools\ContentBuilder\builder) next to this file.
cd /d "%~dp0"
set /p SUSER=Steam build account name: 
steamcmd.exe +login %SUSER% +run_app_build "%~dp0app_build.vdf" +quit
pause
