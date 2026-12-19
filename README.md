# Exportify

Export your Spotify playlists to CSV and download music directly from them.

**Self-hosted instance** – Run locally or on your own server

---

## ✨ Features

- 📊 **Export Playlists to CSV** – Download playlist data with optional artist, album, and audio features
- 🎵 **Download Music** – Download tracks as FLAC, MP3, Opus, or WAV via YouTube
- 🔍 **Advanced Search** – Find playlists by name with smart filters (public/private, owner, collaborative)
- 🌓 **Dark Mode** – Easy on the eyes
- 🗺 **14 Languages** – English, Deutsch, Español, Français, Italiano, Nederlands, Português, Svenska, 日本語, العربية, Ελληνικά, Русский, Українська
- 📱 **Mobile Friendly** – Works on desktop, tablet, and mobile
- ⚙️ **100% Client-Side Export** – Pure Spotify API (no backend needed for export)
- 🚀 **Optional Backend** – Add music downloads with a simple backend server
- 🛡️ **Secure** – All credentials in .env, no hardcoded secrets

---

## 🚀 Quick Start

### Prerequisites

**All Platforms:**
- **Node.js 18+** – [Download](https://nodejs.org) or [via package manager](https://nodejs.org/en/download/package-manager)
- **Python 3** – [Download](https://www.python.org/downloads) or `brew install python3` (macOS)
- **FFmpeg** – [Download](https://ffmpeg.org/download.html) or `brew install ffmpeg` (macOS) or `sudo apt install ffmpeg` (Linux)

**For Music Downloads (Optional):**
- **yt-dlp** – `pip3 install yt-dlp`
- **mutagen** – `pip3 install mutagen`

### Setup (3 Steps)

**1. Clone the project**
```bash
git clone https://github.com/createrman-system/exportify.git
cd exportify
```

**2. Configure Spotify Client ID**
```bash
# Copy the example env file
cp .env.example .env

# Edit .env and add your Spotify Client ID
# See "Get Your Spotify Client ID" section below
```

**3. Run the app**

**Windows:**
```bash
windows.bat
```

**macOS / Linux:**
```bash
./linux.sh
```

**Or manually:**
```bash
yarn install
yarn dev
```

Then open in browser:
- **Frontend:** http://127.0.0.1:3000
- **Backend:** http://127.0.0.1:3001

---

## 📖 Usage

### Export Playlists to CSV

1. Click **"Get Started"**
2. Grant Exportify read-only access to your playlists
3. Select a playlist and click **"Export"**
4. CSV file downloads automatically

**What's Exported:**
- Track URI, name, artist(s), album, release date, duration, popularity, ISRC, and more

**Optional Data:**
- Click ⚙️ to include artist genres, audio features (danceability, energy, etc.), or album data

**Liked Songs:**
- Scroll to "Liked Songs" and export it like any other playlist

**Export All:**
- Click "Export All" to download a zip file with all your playlists at once

**Albums:**
- Currently not supported via Spotify API (limitation of the Web API)

### Search Playlists

Use the search bar to find playlists by name. Advanced search with filters:

| Query | Meaning |
|-------|---------|
| `public:true` | Only public playlists |
| `public:false` | Only private playlists |
| `collaborative:true` | Only collaborative playlists |
| `owner:me` | Only playlists you own |
| `owner:username` | Playlists by a specific user |

### Download Music (Optional Backend Feature)

**Requires:** Backend server running + system dependencies (FFmpeg, yt-dlp, mutagen)

1. Click **"Download Music"** next to any playlist
2. Select format (FLAC, MP3, Opus, WAV) and quality
3. Configure folder organization (optional)
4. Monitor progress in real-time
5. Zip file downloads when complete

**Supported Formats:**
- **FLAC** (lossless, largest files, best quality)
- **MP3** (compressed, widely compatible)
- **Opus** (modern, efficient, smaller than MP3)
- **WAV** (uncompressed PCM, large files)

**Quality Options (for MP3/Opus):**
- 128 kbps (smallest, lower quality)
- 192 kbps (default, good balance)
- 256 kbps (high quality)
- 320 kbps (maximum)

---

## 🖥️ Installation by Platform

### Windows

1. **Install Node.js**
   - Download from [nodejs.org](https://nodejs.org)
   - Or: `choco install nodejs` (if using Chocolatey)

2. **Install Python 3**
   - Download from [python.org](https://www.python.org/downloads)
   - Or: `choco install python` (if using Chocolatey)

3. **Install FFmpeg**
   - Download from [ffmpeg.org](https://ffmpeg.org/download.html)
   - Or: `choco install ffmpeg` (if using Chocolatey)

4. **Run the app**
   ```bash
   windows.bat
   ```

### macOS

```bash
# Install Homebrew if needed: https://brew.sh

brew install node python3 ffmpeg
pip3 install yt-dlp mutagen

# Clone and run
git clone https://github.com/createrman-system/exportify.git
cd exportify
cp .env.example .env
# Edit .env with your Spotify Client ID
./linux.sh
```

### Linux (Debian/Ubuntu)

```bash
# Install dependencies
sudo apt update
sudo apt install nodejs npm python3 python3-pip ffmpeg

pip3 install yt-dlp mutagen

# Clone and run
git clone https://github.com/createrman-system/exportify.git
cd exportify
cp .env.example .env
# Edit .env with your Spotify Client ID
./linux.sh
```

### Docker

```bash
# Build and run with Docker Compose
docker-compose up
```

Then open http://127.0.0.1:3000

---

## 🔑 Get Your Spotify Client ID

### Step-by-Step Guide

1. **Go to Spotify Developer Dashboard**
   - Visit https://developer.spotify.com/dashboard
   - Log in with your Spotify account (create one if you don't have it)

2. **Create a New App**
   - Click the **"Create an App"** button
   - Accept the terms and conditions
   - Fill in the app name and description
   - Click **"Create"**

3. **Copy Your Client ID**
   - You'll see a "Client ID" field in your app settings
   - Copy this value

4. **Add to .env**
   - Open the `.env` file in Exportify
   - Find the line: `REACT_APP_SPOTIFY_CLIENT_ID=your_spotify_client_id_here`
   - Replace `your_spotify_client_id_here` with your Client ID
   - Save the file

5. **Start the app**
   - Run `windows.bat` (Windows) or `./linux.sh` (macOS/Linux)
   - Exportify will now use your Client ID

**Note:** The Client ID is public by design for Spotify apps. It's safe to have it in your `.env` file.

---

## ⚙️ Configuration

Edit `.env` to customize:

```
# Spotify Client ID (required)
REACT_APP_SPOTIFY_CLIENT_ID=your_id_here

# Download format (default: flac)
DOWNLOAD_FORMAT=flac

# Download quality in kbps for MP3/Opus (default: 192)
DOWNLOAD_QUALITY=192

# Backend port (default: 3001)
BACKEND_PORT=3001

# Frontend host (default: 127.0.0.1)
HOST=127.0.0.1
```

---

## 🚨 Troubleshooting

### "FFmpeg not found"

**Windows:**
- Download from https://ffmpeg.org/download.html
- Or: `choco install ffmpeg`

**macOS:**
- `brew install ffmpeg`

**Linux:**
- `sudo apt install ffmpeg` (Debian/Ubuntu)
- `sudo yum install ffmpeg` (Fedora/RHEL)
- `sudo pacman -S ffmpeg` (Arch)

**Verify installation:**
```bash
ffmpeg -version
```

---

### "yt-dlp not found"

Install via pip:
```bash
pip3 install yt-dlp
```

Verify installation:
```bash
yt-dlp --version
```

---

### "Spotify Client ID not configured"

1. Run: `cp .env.example .env`
2. Edit `.env` and add your Client ID (see [Get Your Spotify Client ID](#get-your-spotify-client-id))
3. Restart the app

---

### "Spotify Login Failed"

- Make sure you've set a valid Spotify Client ID in `.env`
- Clear your browser cache and cookies
- Try a different browser
- Check Spotify's service status: https://status.spotify.dev

---

### "Download not starting / stuck on 'Starting download'"

1. Make sure the backend server is running (you should see "Backend: http://127.0.0.1:3001" in startup output)
2. Check that FFmpeg is installed: `ffmpeg -version`
3. Check that yt-dlp is installed: `yt-dlp --version`
4. Try a smaller playlist first (10–20 tracks)
5. Check your internet connection

---

### "Download failing for certain tracks"

- Some tracks may not be available on YouTube
- YouTube may rate-limit requests (the app will retry automatically)
- Some channels block yt-dlp; this is normal and expected
- Try the download again later

---

### "Port 3000 or 3001 already in use"

**For port 3001 (backend):**
```bash
BACKEND_PORT=3002 yarn server
```

**For port 3000 (frontend):**
```bash
PORT=3002 yarn start
```

---

### "Node dependencies won't install"

Delete `node_modules` and `yarn.lock`, then reinstall:
```bash
rm -rf node_modules yarn.lock
yarn install
```

On Windows:
```bash
rmdir /s /q node_modules
del yarn.lock
yarn install
```

---

## 📚 Development

### Project Structure

```
exportify/
├── src/                    # React frontend (TypeScript)
│   ├── components/        # React components
│   ├── auth.ts           # Spotify OAuth
│   └── App.tsx           # Main app component
├── server.js             # Express backend
├── download.py           # Python download worker
├── package.json          # Node dependencies
├── .env.example          # Environment template
├── windows.bat           # Windows startup script
├── linux.sh              # macOS/Linux startup script
└── README.md             # This file
```

### Commands

```bash
yarn install              # Install Node dependencies
yarn start                # Frontend only (port 3000)
yarn server               # Backend only (port 3001)
yarn dev                  # Frontend + backend together
yarn build                # Production build
yarn test                 # Run tests
```

### Tech Stack

**Frontend:**
- React 18 + TypeScript
- Bootstrap 5
- react-i18next (internationalization)
- Axios

**Backend:**
- Node.js + Express
- Python 3 (download worker)
- yt-dlp + FFmpeg
- Mutagen (metadata)

### Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Make your changes
4. Test thoroughly
5. Commit: `git commit -am "Add my feature"`
6. Push: `git push origin feature/my-feature`
7. Create a Pull Request

---

## 📋 Re-importing Playlists into Spotify

Once you've exported and (optionally) downloaded your music:

1. Export a playlist as CSV from Exportify
2. Open the CSV in Excel, Google Sheets, or a text editor
3. Copy the **Track URI** column (values like `spotify:track:xxx`)
4. Create a new playlist in Spotify
5. Paste the URIs into the new playlist
6. Spotify will add all tracks automatically

**Note:** You can copy 100+ URIs at a time; Spotify handles bulk imports well.

---

## ℹ️ Notes & Limitations

- **Folders:** Spotify API doesn't support playlist folders; they won't appear in exports
- **Liked Songs:** Supported for export but requires additional setup for downloads
- **Albums:** Spotify API limitation; albums aren't directly accessible via playlists
- **Privacy:** Pure export is 100% client-side; no data is sent anywhere
- **Rate Limits:** Large exports (1000s of playlists) may take time due to Spotify API rate limiting
- **Music Download:** Respects copyright; use responsibly and only for personal use
- **Downloaded Files:** Stored in `downloads/` folder; cleanup after 24 hours

---

## 🛡️ Security & Privacy

- **No data collection:** Exportify doesn't track or collect user data
- **Client-side export:** All Spotify API calls happen in your browser
- **Backend optional:** Music download feature is optional; pure export works without it
- **Credentials in .env:** Never hardcoded; stored only locally
- **No remote storage:** All files stay on your machine

---

## 📄 Legal

- **Disclaimer:** This project is not affiliated with Spotify. It's an independent tool using the Spotify Web API.
- **License:** See [LICENSE](LICENSE)
- **Credits:** Originally based on [watsonbox/exportify](https://github.com/watsonbox/exportify). This fork adds music download feature and cross-platform improvements.
- **Music Downloads:** Downloaded music is for personal use only. Respect copyright laws in your jurisdiction.

---

## 💬 Support & Contributing

- **Issues:** Report bugs at [GitHub Issues](https://github.com/createrman-system/exportify/issues)
- **Feature Requests:** Suggest new features via [GitHub Discussions](https://github.com/createrman-system/exportify/discussions)
- **Contributing:** Pull requests welcome! See [Contributing](#contributing)

---

## 🎵 Enjoy!

Happy exporting and downloading! 🎵

For updates and latest features, check the [GitHub repository](https://github.com/createrman-system/exportify).
