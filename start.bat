@echo off
setlocal
title Klepi-Spiel
cd /d "%~dp0"
set "PORT=8000"
set "URL=http://localhost:%PORT%/"
if /i "%~1"=="editor" set "URL=%URL%editor.html"

rem Laeuft das Spiel schon? Dann nur den Browser oeffnen.
curl -s -m 2 "http://127.0.0.1:%PORT%/index.html" 2>nul | findstr /c:"Roboter rettet das Quartal" >nul
if not errorlevel 1 (
  curl -s -I -m 2 "http://127.0.0.1:%PORT%/index.html" 2>nul | findstr /i /c:"no-cache" >nul
  if errorlevel 1 (
    echo Es laeuft noch ein aelterer Webserver fuer das Spiel.
    echo Bitte sein Fenster schliessen und start.bat noch einmal oeffnen.
    pause
    exit /b 1
  )
  echo Das Spiel laeuft schon, der Browser wird geoeffnet.
  start "" "%URL%"
  exit /b 0
)

rem Belegt ein anderes Programm den Anschluss?
netstat -ano -p tcp | findstr /r /c:":%PORT%  *0\.0\.0\.0:0" >nul
if not errorlevel 1 (
  echo Port %PORT% ist von einem anderen Programm belegt.
  echo Bitte dieses Programm beenden und start.bat noch einmal oeffnen.
  pause
  exit /b 1
)

rem Python suchen. Der Aufruf mit --version erkennt auch den leeren Platzhalter aus dem Microsoft Store.
set "PY="
py -3 --version >nul 2>nul && set "PY=py -3"
if not defined PY python --version >nul 2>nul && set "PY=python"
if not defined PY (
  echo Python fehlt. Bitte von https://www.python.org/downloads/ installieren
  echo und dabei "Add python.exe to PATH" ankreuzen.
  pause
  exit /b 1
)

echo.
echo   Klepi-Spiel:   http://localhost:%PORT%/
echo   Level-Editor:  http://localhost:%PORT%/editor.html
echo.
echo   Dieses Fenster offen lassen, solange du spielst.
echo   Zum Beenden das Fenster schliessen.
echo.

rem Der Browser startet eine Sekunde spaeter, damit der Webserver schon bereit ist.
start "" /b cmd /c "ping -n 2 127.0.0.1 >nul & start "" "%URL%""
%PY% server.py %PORT%

echo Der Webserver wurde beendet.
pause
