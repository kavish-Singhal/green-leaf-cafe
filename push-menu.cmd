@echo off
rem Double-click helper: pushes menu\menu.csv to the live menu.
cd /d "%~dp0"
node scripts\push-menu.mjs %*
echo.
pause
