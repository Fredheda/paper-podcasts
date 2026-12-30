from datetime import datetime
from pathlib import Path
from unittest.mock import MagicMock

from src.models.narration import Language, Narration, Voice
from src.models.paper import Paper
from src.pipeline.paper_pipeline import PaperPipeline
from src.services.speech_service import Speech
from src.services.summary_service import Summary


def test_an_upload_id_from_outside_cannot_leave_its_folder() -> None:
    paper = Paper("upload-/../../x", "Report", [], "", datetime(2025, 1, 1))
    assert "/" not in paper.cleaned_title


def test_two_uploads_with_one_title_keep_their_own_files(tmp_path: Path) -> None:
    arxiv, pdf, summaries, speech = (MagicMock() for _ in range(4))
    pdf.extract.side_effect = lambda path: path.read_text()
    summaries.summarize.return_value = Summary("summary", None)
    speech.generate_audio.return_value = Speech(b"audio", [])
    pipeline = PaperPipeline(
        arxiv, pdf, summaries, speech, tmp_path, MagicMock(), MagicMock()
    )

    for name in ("one", "two"):
        paper = Paper(f"upload-{name}", "Report", [], "", datetime(2025, 1, 1))
        pipeline.save_upload("fred", paper, name.encode())
        pipeline.process_paper(
            "fred", paper, Narration(Voice.ELARA, Language.ENGLISH), MagicMock()
        )

    extracts = tmp_path.glob("fred/*/extracted/*.md")
    assert {path.read_text() for path in extracts} == {"one", "two"}


def test_every_artifact_reaches_the_store(tmp_path: Path) -> None:
    """In Azure the container's disk is lost, so only uploaded files survive.

    The browser suite cannot see this: local storage has nothing to upload.
    """
    stored: dict[str, bytes] = {}
    arxiv, pdf, summaries, speech, blobs = (MagicMock() for _ in range(5))
    arxiv.download_paper.side_effect = lambda _paper, path: path.write_bytes(b"pdf")
    pdf.extract.return_value = "text"
    summaries.summarize.return_value = Summary("summary", None)
    speech.generate_audio.return_value = Speech(b"audio", [("s", 0.0)])
    blobs.upload_file.side_effect = lambda path, local: stored.update(
        {path: local.read_bytes()}
    )
    pipeline = PaperPipeline(
        arxiv, pdf, summaries, speech, tmp_path, blobs, MagicMock()
    )

    pipeline.process_paper(
        "fred",
        Paper("2501.00001", "A Title", [], "", datetime(2025, 1, 1)),
        Narration(Voice.ELARA, Language.ENGLISH),
        MagicMock(),
    )

    assert stored == {
        "fred/A_Title/A_Title.pdf": b"pdf",
        "fred/A_Title/extracted/A_Title.md": b"text",
        "fred/A_Title/summaries/summary_A_Title.txt": b"summary",
        "fred/A_Title/audio/A_Title.mp3": b"audio",
        # Replaces the board of an earlier run, which would not fit this audio.
        "fred/A_Title/board/A_Title.json": b"null",
    }
