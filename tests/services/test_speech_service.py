from unittest.mock import MagicMock

from elevenlabs.core.api_error import ApiError

from src.models.narration import Language, Narration, Voice
from src.services.speech_service import Speech, SpeechService, html_to_speech_text


def test_summary_html_is_not_spoken() -> None:
    spoken = html_to_speech_text(
        "<h2>Findings</h2><p>Q&amp;A with <em>small</em> models, p &lt; 0.05.</p>"
    )
    assert spoken.split("\n\n") == [
        "Findings",
        "Q&A with small models, p < 0.05.",
        "",
    ]


def test_a_voice_model_without_timings_still_gives_audio() -> None:
    service = SpeechService("test")
    service.client = MagicMock()
    voice = service.client.text_to_speech
    voice.convert_with_timestamps.side_effect = ApiError(status_code=400)
    voice.convert.return_value = [b"au", b"dio"]

    narration = Narration(Voice.TALIA, Language.GERMAN)
    assert service.generate_audio("<p>Hi</p>", narration) == Speech(b"audio", [])
    for call in (voice.convert_with_timestamps, voice.convert):
        assert call.call_args.kwargs["voice_id"] == Voice.TALIA
        assert call.call_args.kwargs["language_code"] == "de"
