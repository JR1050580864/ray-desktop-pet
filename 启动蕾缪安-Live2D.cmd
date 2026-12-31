@echo off
setlocal
set "ELECTRON_RUN_AS_NODE="
set "RUNTIME=%~dp0runtime"
if not exist "%RUNTIME%\node_modules\electron\dist\electron.exe" (
  echo Missing local runtime. Run runtime\setup.cmd first.
  pause
  exit /b 1
)
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  start "" "%RUNTIME%\node_modules\electron\dist\electron.exe" "%RUNTIME%" --2d --operator=Lemuen
) else (
  node.exe "%RUNTIME%\engine.cjs" --operator=Lemuen
  if errorlevel 1 pause
)
