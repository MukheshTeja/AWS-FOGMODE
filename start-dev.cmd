@echo off
setlocal
where node.exe >nul 2>nul
if errorlevel 1 (
    echo Install Node.js 22.19 or newer to run Fog Mode.
    pause
    exit /b 1
)
node.exe "%~dp0scripts\start-dev.mjs"
set "FOG_MODE_EXIT=%errorlevel%"
if not "%FOG_MODE_EXIT%"=="0" pause
exit /b %FOG_MODE_EXIT%
