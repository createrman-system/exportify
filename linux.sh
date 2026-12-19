#!/bin/bash
# Exportify startup script for Linux and macOS
#
# Prerequisites:
#   - Node.js 18+ (via nvm, homebrew, or package manager)
#   - Python 3 (via brew or package manager)
#   - FFmpeg (via brew or package manager)
#   - yt-dlp: pip install yt-dlp
#   - mutagen: pip install mutagen
#
# Setup your Spotify Client ID in .env before running

set -e

echo ""
echo "========================================"
echo "Exportify - Linux/macOS Setup & Run"
echo "========================================"
echo ""

# Check for Node.js
if ! command -v node &> /dev/null; then
    echo "ERROR: Node.js not found."
    echo ""
    echo "Please install Node.js:"
    echo "  macOS:  brew install node"
    echo "  Linux:  See https://nodejs.org/en/download/package-manager"
    echo ""
    exit 1
fi
NODE_VERSION=$(node --version)
echo "[OK] Found Node.js: $NODE_VERSION"

# Check for Python 3
if ! command -v python3 &> /dev/null; then
    echo "ERROR: Python 3 not found."
    echo ""
    echo "Please install Python 3:"
    echo "  macOS:  brew install python3"
    echo "  Linux:  sudo apt install python3 (or equivalent)"
    echo ""
    exit 1
fi
PYTHON_VERSION=$(python3 --version)
echo "[OK] Found Python 3: $PYTHON_VERSION"

# Check for FFmpeg
if ! command -v ffmpeg &> /dev/null; then
    echo "ERROR: FFmpeg not found."
    echo ""
    echo "Please install FFmpeg:"
    echo "  macOS:  brew install ffmpeg"
    echo "  Linux:  sudo apt install ffmpeg (or equivalent)"
    echo ""
    exit 1
fi
echo "[OK] Found FFmpeg"

echo ""

# Install Node dependencies if needed
if [ ! -d "node_modules" ]; then
    echo "Installing Node dependencies (this may take a minute)..."
    yarn install
    echo ""
fi

# Install Python dependencies if needed
echo "Checking Python dependencies..."
python3 -m pip show yt-dlp > /dev/null 2>&1 || {
    echo "  Installing yt-dlp..."
    python3 -m pip install yt-dlp || {
        echo "  WARNING: Failed to install yt-dlp. Download feature may not work."
    }
}

python3 -m pip show mutagen > /dev/null 2>&1 || {
    echo "  Installing mutagen..."
    python3 -m pip install mutagen || {
        echo "  WARNING: Failed to install mutagen. Metadata may not be embedded."
    }
}

# Check for .env file
if [ ! -f ".env" ]; then
    echo ""
    echo "WARNING: .env file not found!"
    echo "  1. Copy .env.example to .env: cp .env.example .env"
    echo "  2. Edit .env and add your Spotify Client ID"
    echo "  3. See README.md for instructions on getting a Client ID"
    echo ""
fi

echo ""
echo "========================================"
echo "Starting Exportify"
echo "========================================"
echo ""
echo "Frontend: http://127.0.0.1:3000"
echo "Backend:  http://127.0.0.1:3001"
echo "Health:   http://127.0.0.1:3001/health"
echo ""
echo "Press CTRL+C to stop"
echo ""

# Start the app
yarn dev
