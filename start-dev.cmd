@echo off
setlocal
where node.exe >nul 2>nul
if errorlevel 1 (
    echo Install Node.js 22.19 or newer to run Rail Relay.
    pause
    exit /b 1
)
node.exe "%~dp0scripts\start-dev.mjs"
set "RAIL_RELAY_EXIT=%errorlevel%"
if not "%RAIL_RELAY_EXIT%"=="0" pause
exit /b %RAIL_RELAY_EXIT%
