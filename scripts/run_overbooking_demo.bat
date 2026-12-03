@echo off
chcp 65001 >nul
echo Dang mo Cong cu Kiem thu Chong Ban Vuot Cho (TravelHub Overbooking Tool)...
python "%~dp0demo_overbooking_tool.py"
if errorlevel 1 pause
