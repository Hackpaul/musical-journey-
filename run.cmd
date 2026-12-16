@echo off
setlocal
if exist "%~dp0runtime\python.exe" (
    "%~dp0runtime\python.exe" "%~dp0launcher.py" %*
) else (
    py -3 -V >nul 2>&1
    if errorlevel 1 (
        python -V >nul 2>&1
        if errorlevel 1 (
            echo Install Python 3.10 or newer, or extract the Windows portable ZIP.
            pause
            exit /b 1
        )
        python "%~dp0launcher.py" %*
    ) else (
        py -3 "%~dp0launcher.py" %*
    )
)
if errorlevel 1 (
    pause
    exit /b 1
)
