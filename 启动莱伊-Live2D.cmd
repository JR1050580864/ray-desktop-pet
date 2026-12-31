@echo off
setlocal
set "ELECTRON_RUN_AS_NODE="
set "RAYROOT=%~dp0runtime"
if not exist "%RAYROOT%\node_modules\electron\dist\electron.exe" (
  echo Missing local runtime. Run runtime\setup.cmd first.
  pause
  exit /b 1
)
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  start "" "%RAYROOT%\node_modules\electron\dist\electron.exe" "%RAYROOT%" --2d
) else (
  node.exe "%RAYROOT%\engine.cjs"
  if errorlevel 1 pause
)
