"""
Music downloader module
Handles YouTube downloading and format conversion
"""

import os
import yt_dlp
import shutil
import logging

logger = logging.getLogger(__name__)


class MusicDownloader:
    """Download and convert audio from YouTube"""

    def __init__(self, ffmpeg_path, output_format='flac', quality='192'):
        self.ffmpeg_path = ffmpeg_path
        self.output_format = output_format.lower()
        self.quality = str(quality)

    def download(self, video_url, track_name, output_dir, on_progress=None):
        """
        Download and convert audio from YouTube
        
        Args:
            video_url: YouTube URL
            track_name: Track name for output filename
            output_dir: Output directory
            on_progress: Callback function for progress updates
        
        Returns:
            str: Path to downloaded file or None if failed
        """

        try:
            # Create safe filename
            safe_filename = self._sanitize_filename(track_name)
            if not safe_filename:
                safe_filename = "track"

            # Build postprocessor config
            postprocessor = self._get_postprocessor_config()

            # Build yt-dlp options
            ydl_opts = {
                'format': 'bestaudio/best',
                'ffmpeg_location': self.ffmpeg_path,
                'postprocessors': [postprocessor],
                'writethumbnail': True,
                'nocheckcertificate': True,
                'no_warnings': False,
                'quiet': False,
                'outtmpl': os.path.join(output_dir, f'{safe_filename}.%(ext)s'),
                'socket_timeout': 30,
                'retries': 3,
            }

            if on_progress:
                ydl_opts['progress_hooks'] = [on_progress]

            # Download and convert
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                logger.info(f"Downloading: {video_url}")
                info = ydl.extract_info(video_url, download=True)
                
                # Get the output filename
                output_filename = ydl.prepare_filename(info)
                # Replace extension with target format
                output_path = os.path.splitext(output_filename)[0] + f'.{self.output_format}'
                
                if os.path.exists(output_path):
                    logger.info(f"Downloaded to: {output_path}")
                    return output_path
                else:
                    logger.error(f"Output file not found: {output_path}")
                    return None

        except Exception as e:
            logger.error(f"Download error: {e}")
            return None

    def _sanitize_filename(self, filename):
        """
        Create safe filename from track name
        
        Args:
            filename: Original filename/track name
        
        Returns:
            str: Safe filename
        """
        # Keep only alphanumeric, spaces, hyphens, underscores, and parentheses
        safe = "".join(c for c in filename if c.isalnum() or c in ' -_()')
        safe = safe.strip()
        
        # Limit length
        if len(safe) > 200:
            safe = safe[:200]
        
        return safe

    def _get_postprocessor_config(self):
        """
        Get FFmpeg postprocessor configuration based on format
        
        Returns:
            dict: Postprocessor configuration
        """
        config = {
            'key': 'FFmpegExtractAudio',
            'preferredcodec': self.output_format,
        }

        if self.output_format == 'flac':
            config['preferredquality'] = '0'  # Lossless
        elif self.output_format == 'mp3':
            config['preferredquality'] = self.quality
        elif self.output_format == 'opus':
            config['preferredquality'] = self.quality
        elif self.output_format == 'wav':
            config['preferredquality'] = '0'

        return config

    @staticmethod
    def find_ffmpeg():
        """
        Find FFmpeg in system PATH
        
        Returns:
            str: Path to ffmpeg or raises RuntimeError
        """
        ffmpeg_path = shutil.which('ffmpeg')
        if not ffmpeg_path:
            raise RuntimeError(
                "FFmpeg not found in system PATH. "
                "Please install FFmpeg:\n"
                "  Windows: choco install ffmpeg (or download from ffmpeg.org)\n"
                "  macOS: brew install ffmpeg\n"
                "  Linux: sudo apt install ffmpeg (or equivalent)"
            )
        return ffmpeg_path
