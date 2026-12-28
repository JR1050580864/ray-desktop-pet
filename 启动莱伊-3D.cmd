@echo off
setlocal
set "ELECTRON_RUN_AS_NODE="
set "RAYROOT=%~dp0runtime"
if not exist "%RAYROOT%\node_modules\electron\dist\electron.exe" (
  echo Missing local runtime. Run runtime\setup.cmd first.
  pause
  exit /b 1
)
start "" "%RAYROOT%\node_modules\electron\dist\electron.exe" "%RAYROOT%" --3d
