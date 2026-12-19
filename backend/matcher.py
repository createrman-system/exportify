"""
YouTube video matcher for music tracks
Improves search results by trying different query strategies
"""

import yt_dlp
import logging

logger = logging.getLogger(__name__)

class YouTubeMatcher:
    """Find the best YouTube video for a Spotify track"""

    def __init__(self, max_retries=3):
        self.max_retries = max_retries

    def find_video(self, artist_name, track_name, duration_ms=None):
        """
        Find best YouTube video for a track
        
        Args:
            artist_name: Artist name from Spotify
            track_name: Track name from Spotify
            duration_ms: Track duration in milliseconds (optional, for validation)
        
        Returns:
            dict: Video info from yt-dlp or None if not found
        """
        
        # Build search queries in order of preference
        queries = [
            f"ytsearch1:{artist_name} - {track_name} official audio",
            f"ytsearch1:{artist_name} - {track_name} official",
            f"ytsearch1:{artist_name} - {track_name}",
        ]

        for query in queries:
            try:
                video = self._search_query(query)
                if video:
                    logger.info(f"Found video for '{artist_name} - {track_name}': {video.get('title', 'Unknown')}")
                    return video
            except Exception as e:
                logger.debug(f"Error searching for query '{query}': {e}")
                continue

        logger.warning(f"Could not find video for '{artist_name} - {track_name}'")
        return None

    def _search_query(self, query):
        """
        Execute a single YouTube search query
        
        Args:
            query: YouTube search query string
        
        Returns:
            dict: Video info or None
        """
        try:
            ydl_opts = {
                'quiet': True,
                'no_warnings': True,
                'default_search': 'ytsearch',
                'socket_timeout': 30,
            }

            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(query, download=False)

                if info and 'entries' in info and len(info['entries']) > 0:
                    video = info['entries'][0]
                    return {
                        'id': video.get('id'),
                        'title': video.get('title'),
                        'duration': video.get('duration'),
                        'thumbnail': video.get('thumbnail'),
                        'url': video.get('url'),
                    }

        except Exception as e:
            logger.debug(f"Search query error: {e}")

        return None

    def validate_match(self, video_info, track_name, duration_ms=None):
        """
        Validate if a video matches the expected track
        
        Args:
            video_info: Video info from search
            track_name: Expected track name
            duration_ms: Expected duration in milliseconds
        
        Returns:
            bool: True if video seems to match the track
        """
        
        if not video_info:
            return False

        # Check if track name appears in video title
        video_title = video_info.get('title', '').lower()
        track_lower = track_name.lower()

        if track_lower not in video_title:
            logger.debug(f"Track name not found in video title: {video_title}")
            return False

        # Check duration if provided (allow 10% variance)
        if duration_ms and video_info.get('duration'):
            expected_duration = duration_ms / 1000  # Convert to seconds
            actual_duration = video_info.get('duration', 0)
            variance = abs(actual_duration - expected_duration) / expected_duration

            if variance > 0.1:  # Allow 10% difference
                logger.debug(f"Duration mismatch: expected {expected_duration}s, got {actual_duration}s")
                return False

        return True
