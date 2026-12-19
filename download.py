import os
import csv
import requests
import yt_dlp
import argparse
import json
import sys
import shutil
from mutagen.flac import FLAC, Picture

def find_ffmpeg() -> str:
    """Find FFmpeg in system PATH."""
    ffmpeg_path = shutil.which('ffmpeg')
    if not ffmpeg_path:
        raise RuntimeError(
            "FFmpeg not found in system PATH. "
            "Please install FFmpeg:\n"
            "  Windows: choco install ffmpeg (or download from ffmpeg.org)\n"
            "  macOS: brew install ffmpeg\n"
            "  Linux: sudo apt install ffmpeg (Debian/Ubuntu) or equivalent"
        )
    return ffmpeg_path

def get_postprocessor_config(format_name, quality):
    """Get FFmpeg postprocessor configuration based on format."""
    postprocessor = {
        'key': 'FFmpegExtractAudio',
        'preferredcodec': format_name.lower(),
    }

    if format_name.lower() == 'flac':
        postprocessor['preferredquality'] = '0'  # Lossless
    elif format_name.lower() == 'mp3':
        postprocessor['preferredquality'] = str(quality)
    elif format_name.lower() == 'opus':
        postprocessor['preferredquality'] = str(quality)
    elif format_name.lower() == 'wav':
        postprocessor['preferredquality'] = '0'

    return postprocessor

# Set up argument parser
parser = argparse.ArgumentParser(description='Download music from a Spotify playlist CSV.')
parser.add_argument('csv_path', help='Path to the playlist CSV file')
parser.add_argument('--output', '-o', default='Downloads', help='Output folder for downloaded music')
parser.add_argument('--session', help='Session ID for reporting progress')
parser.add_argument('--format', '-f', default='flac', choices=['flac', 'mp3', 'opus', 'wav'],
                    help='Audio format for output files (default: flac)')
parser.add_argument('--quality', '-q', default='192', help='Audio quality in kbps for lossy formats (default: 192)')

args = parser.parse_args()

csv_path = args.csv_path
output_folder = args.output
session_id = args.session
format_name = args.format.lower()
quality = args.quality
os.makedirs(output_folder, exist_ok=True)

def report_progress(status, message, track_index=None, total_tracks=None):
    # Print to local console
    print(f"[{status.upper()}] {message}")

    # Report to Web UI via server callback
    if session_id:
        try:
            requests.post('http://localhost:3001/report-progress', json={
                "sessionId": session_id,
                "status": status,
                "message": message,
                "track_index": track_index,
                "total_tracks": total_tracks
            }, timeout=5)
        except Exception as e:
            print(f"Failed to report progress to server: {e}")

report_progress("processing", "🚀 Starting download script...")
report_progress("processing", f"Format: {format_name.upper()} | Quality: {quality} kbps")

# Check if CSV file exists
if not os.path.exists(csv_path):
    report_progress("error", f"❌ File not found at: {csv_path}")
    exit(1)

# Find FFmpeg in system PATH
try:
    ffmpeg_path = find_ffmpeg()
    report_progress("processing", f"✓ Found FFmpeg at: {ffmpeg_path}")
except RuntimeError as e:
    report_progress("error", f"❌ {str(e)}")
    exit(1)

# Configure yt-dlp
ydl_opts = {
    'format': 'bestaudio/best',
    'ffmpeg_location': ffmpeg_path,
    'postprocessors': [get_postprocessor_config(format_name, quality)],
    'writethumbnail': True,
    'nocheckcertificate': True,
    'no_warnings': False,
    'quiet': False
}

# Read CSV file
try:
    with open(csv_path, mode='r', encoding='utf-8') as file:
        reader = list(csv.DictReader(file))
        total_tracks = len(reader)
        
        for index, row in enumerate(reader):
            track_name = row.get("Track Name")
            artist_name = row.get("Artist Name(s)")
            
            if not track_name:
                continue
                
            report_progress("processing", f"🔍 Searching: {artist_name} — {track_name}...", index + 1, total_tracks)
            
            # Improved search query: try with "official audio" or "lyrics" first
            search_queries = [
                f"ytsearch1:{artist_name} - {track_name} official audio",
                f"ytsearch1:{artist_name} - {track_name}",
            ]
            
            video_info = None
            search_error = None
            
            for search_query in search_queries:
                try:
                    safe_title = "".join([c for c in track_name if c.isalpha() or c.isdigit() or c in ' -_()']).strip()
                    if not safe_title:
                        safe_title = f"track_{index + 1}"
                    
                    ydl_opts['outtmpl'] = f'{output_folder}/{safe_title}.%(ext)s'
                    
                    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                        info = ydl.extract_info(search_query, download=True)
                        if 'entries' in info and len(info['entries']) > 0:
                            video_info = info['entries'][0]
                        else:
                            video_info = info
                    
                    # Success
                    break
                except Exception as e:
                    search_error = str(e)
                    continue
            
            if not video_info:
                report_progress("error", f"❌ Could not find on YouTube: {artist_name} — {track_name}", index + 1, total_tracks)
                continue
            
            # Embed metadata
            try:
                filename = f"{output_folder}/{safe_title}.{format_name}"
                thumbnail_url = video_info.get("thumbnail")
                
                if os.path.exists(filename):
                    # Only embed metadata for formats that support it
                    if format_name == 'flac':
                        audio = FLAC(filename)
                        audio["title"] = track_name
                        audio["artist"] = artist_name
                        audio["album"] = row.get("Album Name", "")
                        audio["date"] = row.get("Album Release Date", "")

                        if thumbnail_url:
                            try:
                                img_data = requests.get(thumbnail_url, timeout=10).content
                                picture = Picture()
                                picture.data = img_data
                                picture.type = 3
                                picture.mime = "image/jpeg"
                                audio.add_picture(picture)
                            except Exception as img_err:
                                pass

                        audio.save()
                    
                    report_progress("success", f"✅ Downloaded: {safe_title}.{format_name}", index + 1, total_tracks)
                else:
                    report_progress("warning", f"⚠️ File {filename} not found after conversion.", index + 1, total_tracks)

            except Exception as e:
                report_progress("error", f"❌ Error processing {track_name}: {str(e)}", index + 1, total_tracks)

    report_progress("completed", "🎉 All available tracks from the list have been processed!")

except Exception as e:
    report_progress("error", f"❌ Error reading CSV: {str(e)}")
    exit(1)
