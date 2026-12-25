"""Tests for text cleaning and the ElevenLabs text-to-speech provider."""

from collections.abc import Iterator
from pathlib import Path
from unittest.mock import patch

import pytest

from src.services.audio_service import clean_text_for_tts
from src.services.tts_providers import ElevenLabsTTSProvider


def test_summary_html_is_not_spoken() -> None:
    spoken = clean_text_for_tts(
        "<h2>Findings</h2><p>Q&amp;A with <em>small</em> models, p &lt; 0.05.</p>"
    )
    assert spoken.split("\n\n") == [
        "Findings",
        "Q&A with small models, p < 0.05.",
        "",
    ]


def test_a_stream_that_breaks_leaves_no_partial_audio(tmp_path: Path) -> None:
    def broken_stream() -> Iterator[bytes]:
        yield b"first chunk"
        raise ConnectionError("stream broke")

    target = tmp_path / "audio" / "paper.mp3"
    with patch("src.services.tts_providers.ElevenLabs") as client_class:
        convert = client_class.return_value.text_to_speech.convert
        convert.return_value = broken_stream()
        provider = ElevenLabsTTSProvider(api_key="test")
        with pytest.raises(ConnectionError):
            provider.generate_audio("Hello", None, target)
    assert not target.exists()
