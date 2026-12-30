@echo off
setlocal DisableDelayedExpansion
where node.exe >nul 2>&1 || (echo Please install Node.js 22 or newer first. & pause & exit /b 1)
set "FLPS_ID="
set /p "FLPS_ID=Paste your extension ID from chrome://extensions/ (Enter to use folder ID): "
node.exe "%~dp0flps-agent.cjs" install
if errorlevel 1 goto finish
choice /c YN /m "Check the extension ID and executables above. Register this bridge"
if errorlevel 2 goto finish
node.exe "%~dp0flps-agent.cjs" install --register
if errorlevel 1 goto finish
choice /c YN /m "Test agy with the single tag meeting (may use cloud model)"
if errorlevel 2 goto finish
node.exe "%~dp0flps-agent.cjs" test
:finish
pause
