@echo off
set "VBS_PATH=%~dp0iniciar-oculto.vbs"
reg add "HKCU\Software\Classes\aivana" /ve /d "Activar agentes" /f
reg add "HKCU\Software\Classes\aivana" /v "URL Protocol" /d "" /f
reg add "HKCU\Software\Classes\aivana\shell\open\command" /ve /d "wscript.exe \"%VBS_PATH%\"" /f
echo Listo!
pause
