@echo off
setlocal
cd /d "%~dp0"
where py.exe >nul 2>&1
if errorlevel 1 goto python
py -3 server.py --diagnose --camera
if errorlevel 1 pause
exit /b
:python
python server.py --diagnose --camera
if errorlevel 1 pause
