"""Turns summaries into speech with ElevenLabs."""

import re
from html import unescape

from elevenlabs.client import ElevenLabs

MODEL = "eleven_v4"
VOICE = "WQP7cQUF5aAS6Axh5yaa"  # "Elara", a narrator


def html_to_speech_text(html: str) -> str:
    """Return the words of a summary without its HTML."""
    # End headings, paragraphs and list items with a break, so they are not read
    # as one sentence, then remove the remaining tags
    text = re.sub(r"</(?:h[1-6]|p|li)>|<br\s*/?>", "\n\n", html, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", "", text)
    # After the tags, so an escaped "<" in the text is not taken for one
    return unescape(text)


class SpeechService:
    def __init__(self, api_key: str) -> None:
        self.client = ElevenLabs(api_key=api_key)

    def generate_audio(self, summary: str) -> bytes:
        """Return an MP3 of the summary being read."""
        return b"".join(
            self.client.text_to_speech.convert(
                voice_id=VOICE,
                text=html_to_speech_text(summary),
                model_id=MODEL,
                output_format="mp3_44100_128",
            )
        )
