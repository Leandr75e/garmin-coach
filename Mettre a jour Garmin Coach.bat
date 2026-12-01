@echo off
chcp 65001 > nul
title Garmin Coach - mise a jour
cd /d "%~dp0"
echo.
echo  Avant de continuer : ouvre l'app Garmin Connect sur ton telephone
echo  et attends que la montre soit synchronisee.
echo.
pause
".venv\Scripts\python.exe" recuperer_donnees.py 7
echo.
echo  Termine ! Rouvre l'app sur ton telephone pour voir tes donnees.
pause
