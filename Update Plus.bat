@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title Update Marinara Engine Plus
echo.
echo  === Marinara Engine Plus updater ===
echo  Merges the devs' latest staging into your "plus" branch.
echo  Close Marinara before running this.
echo.

for /f "tokens=*" %%b in ('git branch --show-current 2^>nul') do set "BR=%%b"
if /I not "!BR!"=="plus" (
    echo  [STOP] This folder is on branch "!BR!", not "plus". Nothing was changed.
    goto :fail
)

git diff --quiet >nul 2>&1 || goto :dirty
git diff --cached --quiet >nul 2>&1 || goto :dirty

echo  [..] Fetching the devs' latest staging...
git fetch upstream staging --quiet
if errorlevel 1 (
    echo  [STOP] Could not reach GitHub. Nothing was changed.
    goto :fail
)

git merge-base --is-ancestor upstream/staging HEAD >nul 2>&1
if not errorlevel 1 (
    echo  [OK] Already up to date with staging.
    goto :push
)

node scripts\protect-launcher-data.mjs check-target upstream/staging
if errorlevel 1 (
    echo  [STOP] Staging failed Marinara's data-format check. Nothing was changed.
    goto :fail
)
node scripts\protect-launcher-data.mjs snapshot
if errorlevel 1 (
    echo  [STOP] Could not snapshot your data first. Nothing was changed.
    goto :fail
)

echo  [..] Merging staging into plus...
git merge --no-edit upstream/staging
if errorlevel 1 (
    git merge --abort >nul 2>&1
    echo.
    echo  [CONFLICT] The devs changed the same lines as one of your Plus patches.
    echo             The merge was undone, so your install is exactly as it was.
    echo             Ask Claude to merge upstream/staging into plus and fix the conflict.
    goto :fail
)
echo  [OK] Merged.
:: Force the next start.bat to rebuild: its own stale-build check does not fire on this install.
if exist packages\server\dist\index.js ren packages\server\dist\index.js index.js.stale
echo  [OK] Next start.bat launch will reinstall and rebuild.

:push
echo  [..] Backing up the plus branch to your GitHub fork...
git push -u origin plus
if errorlevel 1 echo  [WARN] Backup push failed (GitHub sign-in?). Your local install is still fine.
echo.
echo  Done. Launch with start.bat as usual.
pause
exit /b 0

:dirty
echo  [STOP] You have uncommitted code changes. Commit them first (or ask Claude), so
echo         the merge can't mix them up. Nothing was changed.
git status --short --untracked-files=no
:fail
echo.
pause
exit /b 1
