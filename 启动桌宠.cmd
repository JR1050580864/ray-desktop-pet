@echo off
setlocal DisableDelayedExpansion
set "ELECTRON_RUN_AS_NODE="
set "RUNTIME=%~dp0runtime"
set "ELECTRON=%RUNTIME%\node_modules\electron\dist\electron.exe"
if not exist "%ELECTRON%" (
  echo Missing local runtime. Run runtime\setup.cmd first.
  pause
  exit /b 1
)
where.exe node.exe >nul 2>nul
if errorlevel 1 goto direct
node.exe "%RUNTIME%\engine.cjs" %*
if not errorlevel 1 exit /b 0
pause
exit /b 1

:direct
start "" "%ELECTRON%" "%RUNTIME%" %*
