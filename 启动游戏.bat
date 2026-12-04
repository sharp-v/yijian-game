@echo off
cd /d "%~dp0"
echo Starting Yijian desktop...
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js / npm not found. Please install Node.js 22.12+ first.
  pause
  exit /b 1
)
call npm run dev
echo.
echo Process exited. Check the messages above.
pause