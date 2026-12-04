@echo off
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js / npm not found. Please install Node.js 22.12+ first.
  pause
  exit /b 1
)
start "Yijian Vite" cmd /k "npm run dev:web"
timeout /t 4 /nobreak >nul
start "" "http://127.0.0.1:5173/"
pause