@echo off
chcp 65001 > nul
echo ============================================================
echo   CHU DE 04: KHOI DONG HE THONG TICH HOP PORTAL (3 PORTS)
echo ============================================================
echo.

cd /d "%~dp0"

echo [1/3] Dang khoi dong Academic Service (Port 5001)...
start "Academic Service - Port 5001" /D "%~dp0academic-service" cmd /k python app.py

timeout /t 2 /nobreak > nul

echo [2/3] Dang khoi dong Finance Service (Port 5002)...
start "Finance Service - Port 5002" /D "%~dp0finance-service" cmd /k python app.py

timeout /t 2 /nobreak > nul

echo [3/3] Dang khoi dong Student Portal BFF (Port 5000)...
start "Student Portal - Port 5000" /D "%~dp0student-portal" cmd /k python server.py

timeout /t 3 /nobreak > nul

echo.
echo Tat ca 3 dich vu da duoc khoi dong!
echo   - Student Portal UI : http://localhost:5000
echo   - Academic Swagger  : http://localhost:5001/docs
echo   - Finance Swagger   : http://localhost:5002/docs
echo.
start http://localhost:5000
pause
