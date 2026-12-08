@echo off
cd /d "%~dp0"
node install.mjs install --live
if errorlevel 1 goto end
echo.
echo Restart OpenCode, then press Ctrl+Alt+W.
:end
echo.
pause
