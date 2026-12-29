@echo off
cd /d "%~dp0"
node bin\quotatruth.js desktop --demo
if errorlevel 1 pause
