"""Turns summaries into speech with ElevenLabs."""

import base64
import logging
import re
from dataclasses import dataclass
from html import unescape

from elevenlabs.client import ElevenLabs
from elevenlabs.core.api_error import ApiError

from ..models.narration import Narration

logger = logging.getLogger(__name__)

MODEL = "eleven_v4"
FORMAT = "mp3_44100_128"


type SpokenCharacter = tuple[str, float]
"""One character of the text and the second in the audio at which it starts."""


@dataclass(frozen=True)
class Speech:
    audio: bytes
    spoken: list[SpokenCharacter]
    """Empty if ElevenLabs gave no timings."""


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

    def generate_audio(self, summary: str, narration: Narration) -> Speech:
        """Return an MP3 of the summary being read, and when each character is."""
        text = html_to_speech_text(summary)
        try:
            response = self.client.text_to_speech.convert_with_timestamps(
                voice_id=narration.voice,
                text=text,
                model_id=MODEL,
                language_code=narration.language,
                output_format=FORMAT,
            )
        except ApiError as e:
            # ElevenLabs does not document timings for this model. Without them
            # there is no whiteboard, but there must still be audio.
            logger.warning(f"No audio with timings, status {e.status_code}")
            audio = self.client.text_to_speech.convert(
                voice_id=narration.voice,
                text=text,
                model_id=MODEL,
                language_code=narration.language,
                output_format=FORMAT,
            )
            return Speech(b"".join(audio), [])
        timings = response.alignment
        return Speech(
            base64.b64decode(response.audio_base_64),
            list(zip(timings.characters, timings.character_start_times_seconds))
            if timings
            else [],
        )
