@echo off
setlocal
cd /d "%~dp0"
call npm.cmd ci --no-audit --no-fund || exit /b 1
node node_modules\electron\install.js || exit /b 1
node test.mjs || exit /b 1
echo Local runtime ready.
