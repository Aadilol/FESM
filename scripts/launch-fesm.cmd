@echo off
setlocal
title FESM
cd /d "%~dp0.."
call npm.cmd run start:local -- --open
if errorlevel 1 (
    echo.
    echo FESM could not start. Check the error above. First-time setup requires Node.js 24 and npm ci.
    pause
    exit /b 1
)
