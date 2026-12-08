@echo off
rem Lance ChessBot sur Windows : demarre le serveur local puis ouvre le navigateur.
rem Prerequis : Node.js installe (https://nodejs.org). Aucune connexion Internet requise.
rem pushd (et non cd /d) : fonctionne aussi depuis un chemin reseau, ex. \\wsl.localhost\... (phase 8).
pushd "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
    echo Node.js est introuvable. Installez-le puis relancez ce fichier.
    pause
    exit /b 1
)
start "" "http://localhost:8080"
node tools\server.js 8080
