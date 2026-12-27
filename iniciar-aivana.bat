@echo off
title Aivana - Lanzador

REM ===== CONFIGURACION =====
REM Pon aqui la ruta del Python donde instalaste pyautogui.
REM Si no sabes cual es, abre CMD y escribe: where python
set PYTHON=C:\Python313\python.exe
set PUERTO=5500

set CARPETA_WEB=%~dp0
set CARPETA_AGENTE=%~dp0aivana-agente

echo.
echo ===== Aivana: iniciando =====
echo.

if not exist "%PYTHON%" (
  echo No encuentro Python en %PYTHON%
  echo Corrige la ruta de PYTHON dentro de este archivo.
  pause
  exit /b 1
)

if not exist "%CARPETA_WEB%index.html" (
  echo No encuentro index.html junto a este archivo.
  pause
  exit /b 1
)

if not exist "%CARPETA_AGENTE%\computer_use.py" (
  echo No encuentro aivana-agente\computer_use.py
  pause
  exit /b 1
)

REM La clave de OpenAI se pide al abrir y no se guarda en el archivo.
if "%OPENAI_API_KEY%"=="" (
  set /p OPENAI_API_KEY=Pega tu clave de OpenAI y presiona Enter: 
)

echo Revisando librerias de Python...
"%PYTHON%" -m pip install -q pyautogui pillow pyperclip

echo Iniciando agente de PC (Use computer)...
start "Aivana - Use computer" cmd /k "cd /d "%CARPETA_AGENTE%" && "%PYTHON%" computer_use.py"

echo Iniciando agente web (plugins de navegador)...
start "Aivana - Agente web" cmd /k "cd /d "%CARPETA_AGENTE%" && "%PYTHON%" servidor.py"

echo Iniciando la pagina en http://127.0.0.1:%PUERTO% ...
start "Aivana - Web" cmd /k "cd /d "%CARPETA_WEB%" && "%PYTHON%" -m http.server %PUERTO% --bind 127.0.0.1"

timeout /t 4 /nobreak >nul
start "" http://127.0.0.1:%PUERTO%

echo.
echo Listo. Aivana esta abierta en el navegador.
echo No cierres las ventanas "Aivana - Use computer", "Aivana - Agente web" ni "Aivana - Web".
echo Para apagar todo, cierra esas tres ventanas.
echo.
pause