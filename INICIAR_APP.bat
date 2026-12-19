@echo off
REM Abre Cartago Viva 360 IA con un servidor local (los navegadores bloquean datos y mapas si se abre index.html con doble clic).
cd /d "%~dp0"
echo Iniciando Cartago Viva 360 IA en http://localhost:8001/  (cierre esta ventana para detenerla)
start "" http://localhost:8001/
python -m http.server 8001
