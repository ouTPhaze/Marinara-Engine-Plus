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

call :review_incoming
if errorlevel 1 (
    echo  [OK] Skipped. Nothing was changed. Ask Claude what's in this batch if you're unsure.
    goto :fail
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
if exist packages\server\dist\index.js.stale del /q packages\server\dist\index.js.stale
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

:: ---- Bouncer: show what's coming and ask before merging ----
:review_incoming
set "NEWCOUNT=0"
for /f %%n in ('git rev-list --count HEAD..upstream/staging') do set "NEWCOUNT=%%n"
echo.
echo  === Incoming from upstream staging: !NEWCOUNT! commits ===
git --no-pager log --no-merges --format="   %%h %%s  [%%an]" HEAD..upstream/staging
echo.
set "INCOMING=%TEMP%\plus-incoming.txt"
set "SCARY=%TEMP%\plus-scary.txt"
git --no-pager diff --name-only HEAD...upstream/staging > "!INCOMING!"
findstr /I /R /C:"\.bat$" /C:"\.cmd$" /C:"\.ps1$" /C:"\.sh$" /C:"\.exe$" /C:"^scripts/" /C:"^win/" /C:"^patches/" /C:"package\.json$" /C:"^pnpm-" /C:"^\.npmrc$" /C:"updates\.routes\.ts$" /C:"Dockerfile" "!INCOMING!" | findstr /V /I /R /C:"^scripts/regressions/" > "!SCARY!"
set "SCARYSIZE=0"
for %%A in ("!SCARY!") do set "SCARYSIZE=%%~zA"
if "!SCARYSIZE!"=="0" goto :review_clean
echo  [!] These touch launcher, updater, install or dependency files - code that runs
echo      on your PC outside the app. Worth a look before saying yes:
for /f "usebackq delims=" %%f in ("!SCARY!") do echo        %%f
goto :review_ask
:review_clean
echo  [OK] Nothing touches launcher, updater, install or dependency files.
:review_ask
echo.
choice /C YN /N /M " Merge these into plus? [Y/N] "
if errorlevel 2 exit /b 1
exit /b 0
