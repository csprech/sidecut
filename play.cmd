@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo SIDECUT needs Node.js to run its local server. Get it from https://nodejs.org & pause & exit /b 1)
node serve.mjs --open
pause
