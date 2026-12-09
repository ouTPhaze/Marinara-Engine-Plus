@echo off
setlocal
cd /d "%~dp0"
title Marinara Engine Plus
:: One launcher: rebuilds only when the code changed, and always keeps a log (via "Start - logged.bat").

powershell -NoProfile -Command "try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:7860/api/health' -TimeoutSec 2; if ($r.status -eq 'ok') { exit 2 } } catch {}; exit 0"
if errorlevel 2 (
    echo  [OK] Marinara is already running. Opening it in your browser.
    start "" "http://127.0.0.1:7860"
    timeout /t 3 >nul
    exit /b 0
)

node plus-needs-rebuild.mjs
if errorlevel 1 (
    echo  [..] Marinara will rebuild before it starts. This takes a few minutes.
    if exist packages\server\dist\index.js.stale del /q packages\server\dist\index.js.stale
    if exist packages\server\dist\index.js ren packages\server\dist\index.js index.js.stale
)

call "Start - logged.bat"
