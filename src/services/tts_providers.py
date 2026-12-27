"""Text-to-Speech provider implementations."""

import logging
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Optional

from elevenlabs.client import ElevenLabs

logger = logging.getLogger(__name__)


class TTSProvider(ABC):
    """Abstract base class for Text-to-Speech providers."""

    @abstractmethod
    def generate_audio(
        self,
        text: str,
        voice: Optional[str],
        output_path: str | Path,
    ) -> str:
        """
        Generate audio from text.

        Args:
            text: Text to convert to speech
            voice: Voice to use (the provider's default if None)
            output_path: Where to save audio file

        Returns:
            Path to generated audio file
        """
        pass


class ElevenLabsTTSProvider(TTSProvider):
    """ElevenLabs Text-to-Speech provider."""

    def __init__(
        self,
        api_key: str,
        model: str = "eleven_v4",
        voice: str = "WQP7cQUF5aAS6Axh5yaa",
    ):
        """
        Initialize ElevenLabs TTS provider.

        Args:
            api_key: ElevenLabs API key
            model: TTS model ID
            voice: Default voice ID ("Elara", a narrator)
        """
        self.model = model
        self.voice = voice
        self.client = ElevenLabs(api_key=api_key)

        logger.info(f"Initialized ElevenLabs TTS: model={model}, voice={voice}")

    def generate_audio(
        self,
        text: str,
        voice: Optional[str],
        output_path: str | Path,
    ) -> str:
        """
        Generate an MP3 using ElevenLabs TTS.

        Args:
            text: Text to convert to speech
            voice: Voice ID to use (uses default if None)
            output_path: Where to save audio

        Returns:
            Path to generated audio file
        """
        voice = voice or self.voice
        logger.info(f"Generating audio: model={self.model}, voice={voice}")

        # Read the whole stream before writing: a stored partial MP3 would later
        # be loaded as finished audio.
        audio = b"".join(
            self.client.text_to_speech.convert(
                voice_id=voice,
                text=text,
                model_id=self.model,
                output_format="mp3_44100_128",
            )
        )

        output_file = Path(output_path)
        output_file.parent.mkdir(parents=True, exist_ok=True)
        output_file.write_bytes(audio)

        logger.info(f"Audio saved to: {output_file}")
        return str(output_file)
