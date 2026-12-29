from src.services.speech_service import html_to_speech_text


def test_summary_html_is_not_spoken() -> None:
    spoken = html_to_speech_text(
        "<h2>Findings</h2><p>Q&amp;A with <em>small</em> models, p &lt; 0.05.</p>"
    )
    assert spoken.split("\n\n") == [
        "Findings",
        "Q&A with small models, p < 0.05.",
        "",
    ]
