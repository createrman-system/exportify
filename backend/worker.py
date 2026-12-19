#!/usr/bin/env python3
"""
Main download worker process
Processes download jobs from the job queue
"""

import os
import sys
import csv
import json
import logging
import argparse
import requests
from pathlib import Path

# Add backend directory to path
sys.path.insert(0, os.path.dirname(__file__))

from matcher import YouTubeMatcher
from downloader import MusicDownloader
from metadata import MetadataHandler

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='[%(asctime)s] [%(levelname)s] %(message)s'
)
logger = logging.getLogger(__name__)


class DownloadWorker:
    """Main download job processor"""

    def __init__(self, job_id, csv_path, output_dir, format_type='flac', quality='192', server_url='http://localhost:3001'):
        self.job_id = job_id
        self.csv_path = csv_path
        self.output_dir = output_dir
        self.format_type = format_type
        self.quality = quality
        self.server_url = server_url

        self.matcher = YouTubeMatcher()
        self.metadata_handler = MetadataHandler()

        try:
            ffmpeg_path = MusicDownloader.find_ffmpeg()
            self.downloader = MusicDownloader(ffmpeg_path, format_type, quality)
        except RuntimeError as e:
            self.report_error(str(e))
            sys.exit(1)

    def run(self):
        """Process the download job"""
        self.report_progress('processing', '🚀 Starting download job...')
        self.report_progress('processing', f'Format: {self.format_type.upper()} | Quality: {self.quality} kbps')

        # Create output directory
        os.makedirs(self.output_dir, exist_ok=True)

        # Validate CSV file
        if not os.path.exists(self.csv_path):
            self.report_error(f'CSV file not found: {self.csv_path}')
            return False

        try:
            # Read playlist from CSV
            tracks = self._read_csv()
            if not tracks:
                self.report_error('No tracks found in CSV')
                return False

            total_tracks = len(tracks)
            self.report_progress('processing', f'Found {total_tracks} tracks to download')

            # Download each track
            successful = 0
            failed = 0

            for index, row in enumerate(tracks):
                track_name = row.get('Track Name', '').strip()
                artist_name = row.get('Artist Name(s)', '').strip()

                if not track_name or not artist_name:
                    self.report_progress('warning', f'⚠️ Skipping track {index + 1}: missing name or artist')
                    failed += 1
                    continue

                # Update progress
                self.report_progress(
                    'processing',
                    f'🔍 [{index + 1}/{total_tracks}] Searching: {artist_name} — {track_name}',
                    index + 1,
                    total_tracks
                )

                try:
                    # Find video
                    video = self.matcher.find_video(artist_name, track_name)
                    if not video:
                        self.report_progress('warning', f'❌ Not found: {artist_name} — {track_name}', index + 1, total_tracks)
                        failed += 1
                        continue

                    # Download and convert
                    output_path = self.downloader.download(
                        video.get('url'),
                        track_name,
                        self.output_dir
                    )

                    if not output_path:
                        self.report_progress('warning', f'⚠️ Failed to download: {track_name}', index + 1, total_tracks)
                        failed += 1
                        continue

                    # Embed metadata
                    metadata = MetadataHandler.get_track_info_from_csv_row(row)
                    metadata['thumbnail_url'] = video.get('thumbnail')
                    self.metadata_handler.embed_metadata(output_path, metadata, self.format_type)

                    self.report_progress('success', f'✅ Downloaded: {track_name}', index + 1, total_tracks)
                    successful += 1

                except Exception as e:
                    logger.error(f'Error downloading {track_name}: {e}')
                    self.report_progress('error', f'❌ Error: {track_name} - {str(e)}', index + 1, total_tracks)
                    failed += 1

            # Summary
            summary = f'✨ Complete: {successful} downloaded, {failed} failed'
            self.report_progress('completed', summary)
            logger.info(summary)
            return True

        except Exception as e:
            logger.error(f'Job failed: {e}')
            self.report_error(str(e))
            return False

    def _read_csv(self):
        """Read and parse CSV file"""
        try:
            with open(self.csv_path, 'r', encoding='utf-8') as f:
                reader = csv.DictReader(f)
                return list(reader)
        except Exception as e:
            logger.error(f'Error reading CSV: {e}')
            return []

    def report_progress(self, status, message, track_index=None, total_tracks=None):
        """Report progress to the server"""
        # Log locally
        logger.info(f'[{status.upper()}] {message}')

        # Report to server if job_id is set
        if self.job_id:
            try:
                payload = {
                    'jobId': self.job_id,
                    'status': status,
                    'message': message,
                    'trackIndex': track_index,
                    'totalTracks': total_tracks,
                }
                requests.post(
                    f'{self.server_url}/api/jobs/{self.job_id}/progress',
                    json=payload,
                    timeout=5
                )
            except Exception as e:
                logger.debug(f'Could not report progress to server: {e}')

    def report_error(self, error_message):
        """Report error to server"""
        logger.error(f'Job error: {error_message}')
        self.report_progress('error', f'❌ {error_message}')


def main():
    """Main entry point"""
    parser = argparse.ArgumentParser(description='Download music from Spotify playlist CSV')
    parser.add_argument('csv_path', help='Path to playlist CSV file')
    parser.add_argument('--output', '-o', default='downloads', help='Output directory')
    parser.add_argument('--job-id', help='Job ID for progress reporting')
    parser.add_argument('--format', '-f', default='flac', choices=['flac', 'mp3', 'opus', 'wav'],
                        help='Audio format')
    parser.add_argument('--quality', '-q', default='192', help='Audio quality in kbps')
    parser.add_argument('--server', default='http://localhost:3001', help='Server URL for progress')

    args = parser.parse_args()

    worker = DownloadWorker(
        args.job_id,
        args.csv_path,
        args.output,
        args.format,
        args.quality,
        args.server
    )

    success = worker.run()
    sys.exit(0 if success else 1)


if __name__ == '__main__':
    main()
