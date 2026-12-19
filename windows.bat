@echo off
REM Exportify startup script for Windows
REM
REM Prerequisites:
REM   - Node.js 18+ from https://nodejs.org
REM   - Python 3 from https://www.python.org/downloads
REM   - FFmpeg from https://ffmpeg.org/download.html or via Chocolatey: choco install ffmpeg
REM   - yt-dlp: pip install yt-dlp
REM   - mutagen: pip install mutagen
REM
REM Setup your Spotify Client ID in .env before running

setlocal enabledelayedexpansion

echo.
echo ========================================
echo Exportify - Windows Setup ^& Run
echo ========================================
echo.

REM Check for Node.js
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Node.js not found.
    echo.
    echo Please install Node.js from: https://nodejs.org
    echo Or via Chocolatey: choco install nodejs
    echo.
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('node --version') do set NODE_VERSION=%%i
echo [OK] Found Node.js: %NODE_VERSION%

REM Check for Python
where python >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Python 3 not found.
    echo.
    echo Please install Python 3 from: https://www.python.org/downloads
    echo Or via Chocolatey: choco install python
    echo.
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('python --version') do set PYTHON_VERSION=%%i
echo [OK] Found Python: %PYTHON_VERSION%

REM Check for FFmpeg
where ffmpeg >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: FFmpeg not found.
    echo.
    echo Please install FFmpeg:
    echo   - Download from: https://ffmpeg.org/download.html
    echo   - Or via Chocolatey: choco install ffmpeg
    echo.
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('ffmpeg -version ^| findstr /R "^ffmpeg"') do set FFMPEG_VERSION=%%i
echo [OK] Found FFmpeg

echo.

REM Install Node dependencies if needed
if not exist "node_modules" (
    echo Installing Node dependencies (this may take a minute)...
    call yarn install
    if !ERRORLEVEL! NEQ 0 (
        echo ERROR: Failed to install Node dependencies
        pause
        exit /b 1
    )
    echo.
)

REM Install Python dependencies if needed
echo Checking Python dependencies...
pip show yt-dlp >nul 2>nul
if !ERRORLEVEL! NEQ 0 (
    echo   Installing yt-dlp...
    pip install yt-dlp
    if !ERRORLEVEL! NEQ 0 (
        echo   WARNING: Failed to install yt-dlp. Download feature may not work.
    )
)

pip show mutagen >nul 2>nul
if !ERRORLEVEL! NEQ 0 (
    echo   Installing mutagen...
    pip install mutagen
    if !ERRORLEVEL! NEQ 0 (
        echo   WARNING: Failed to install mutagen. Metadata may not be embedded.
    )
)

REM Check for .env file
if not exist ".env" (
    echo.
    echo WARNING: .env file not found!
    echo   1. Copy .env.example to .env: copy .env.example .env
    echo   2. Edit .env and add your Spotify Client ID
    echo   3. See README.md for instructions on getting a Client ID
    echo.
)

echo.
echo ========================================
echo Starting Exportify
echo ========================================
echo.
echo Frontend: http://127.0.0.1:3000
echo Backend:  http://127.0.0.1:3001
echo Health:   http://127.0.0.1:3001/health
echo.
echo Press CTRL+C to stop
echo.

REM Start the app
yarn dev

pause
