@echo off
REM Whispering Pines - local server launcher
REM Separated JS modules cannot load via file:// (browser CORS), so serve over HTTP.

cd /d "%~dp0"
set PORT=8000
set URL=http://localhost:%PORT%/index.html

echo Starting local server on %URL%
echo Close this window to stop the game server.
echo.

REM Open the browser shortly after the server starts
start "" cmd /c "timeout /t 2 >nul & start %URL%"

REM Try Python launcher, then python, then Node's npx serve
where py >nul 2>nul
if %errorlevel%==0 (
  py -m http.server %PORT%
  goto :eof
)

where python >nul 2>nul
if %errorlevel%==0 (
  python -m http.server %PORT%
  goto :eof
)

where npx >nul 2>nul
if %errorlevel%==0 (
  npx --yes serve -l %PORT%
  goto :eof
)

echo.
echo No Python or Node found. Install Python from https://python.org
echo (check "Add to PATH"), then double-click start.bat again.
pause
