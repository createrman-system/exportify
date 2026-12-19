"""
Metadata handler for audio files
Embeds track information and album art
"""

import os
import requests
import logging

logger = logging.getLogger(__name__)

try:
    from mutagen.flac import FLAC, Picture
    HAS_MUTAGEN = True
except ImportError:
    HAS_MUTAGEN = False
    logger.warning("Mutagen not installed - metadata embedding will be skipped")


class MetadataHandler:
    """Handle metadata for downloaded tracks"""

    def __init__(self):
        self.has_mutagen = HAS_MUTAGEN

    def embed_metadata(self, file_path, track_info, format_type='flac'):
        """
        Embed metadata and album art in audio file
        
        Args:
            file_path: Path to audio file
            track_info: Dict with track information (title, artist, album, etc.)
            format_type: Audio format (flac, mp3, opus, wav)
        
        Returns:
            bool: True if successful
        """

        if not os.path.exists(file_path):
            logger.warning(f"File not found: {file_path}")
            return False

        # Only FLAC fully supported for now
        if format_type == 'flac':
            return self._embed_flac_metadata(file_path, track_info)
        else:
            logger.debug(f"Metadata embedding not supported for {format_type}")
            return False

    def _embed_flac_metadata(self, file_path, track_info):
        """
        Embed metadata in FLAC file
        
        Args:
            file_path: Path to FLAC file
            track_info: Dict with track information
        
        Returns:
            bool: True if successful
        """

        if not self.has_mutagen:
            logger.warning("Mutagen not available - skipping metadata")
            return False

        try:
            audio = FLAC(file_path)

            # Set basic metadata
            if track_info.get('title'):
                audio['title'] = track_info['title']
            if track_info.get('artist'):
                audio['artist'] = track_info['artist']
            if track_info.get('album'):
                audio['album'] = track_info['album']
            if track_info.get('date'):
                audio['date'] = track_info['date']

            # Add album art if available
            if track_info.get('thumbnail_url'):
                self._add_album_art(audio, track_info['thumbnail_url'])

            # Save metadata
            audio.save()
            logger.info(f"Embedded metadata in: {file_path}")
            return True

        except Exception as e:
            logger.error(f"Error embedding FLAC metadata: {e}")
            return False

    def _add_album_art(self, audio, thumbnail_url):
        """
        Download and add album art to FLAC file
        
        Args:
            audio: FLAC audio object
            thumbnail_url: URL to thumbnail image
        """

        try:
            # Download image
            response = requests.get(thumbnail_url, timeout=10)
            response.raise_for_status()

            img_data = response.content

            # Create picture object
            picture = Picture()
            picture.data = img_data
            picture.type = 3  # Cover front
            picture.mime = "image/jpeg"

            # Add to audio
            audio.add_picture(picture)
            logger.info("Added album art")

        except Exception as e:
            logger.warning(f"Could not add album art: {e}")

    @staticmethod
    def get_track_info_from_csv_row(row):
        """
        Extract track information from CSV row
        
        Args:
            row: Dict from CSV reader
        
        Returns:
            dict: Extracted track information
        """
        return {
            'title': row.get('Track Name', ''),
            'artist': row.get('Artist Name(s)', ''),
            'album': row.get('Album Name', ''),
            'date': row.get('Album Release Date', ''),
        }
