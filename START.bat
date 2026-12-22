@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Установите Node.js 22 или новее: https://nodejs.org
  pause
  exit /b 1
)
if not exist node_modules\three call npm.cmd install
start "" http://localhost:3000
node server.mjs
pause
