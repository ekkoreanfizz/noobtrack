@echo off
title Noobitracker
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js n'est pas installe sur cet ordinateur.
  echo   Installe la version LTS depuis https://nodejs.org puis relance ce fichier.
  echo.
  start "" https://nodejs.org
  pause
  exit /b 1
)

if not exist node_modules (
  echo Premiere ouverture : installation des composants, 1 a 2 minutes...
  call npm install
  if errorlevel 1 ( echo. & echo Echec de l'installation. & pause & exit /b 1 )
)

echo Preparation de Noobitracker...
call npm run build >nul
if errorlevel 1 ( echo. & echo Echec de la preparation : lance "npm run build" pour voir l'erreur. & pause & exit /b 1 )

echo.
echo   Noobitracker est ouvert sur http://localhost:5173
echo   Garde cette fenetre ouverte pendant que tu utilises l'appli
echo   (elle va chercher les cours). Ferme-la pour arreter.
echo.
call npm run preview -- --open
pause
