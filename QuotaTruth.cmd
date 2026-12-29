@echo off
cd /d "%~dp0"
node bin\quotatruth.js desktop
if errorlevel 1 pause
