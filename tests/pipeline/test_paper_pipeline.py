from datetime import datetime
from pathlib import Path
from unittest.mock import MagicMock

import pytest

from src.models.narration import Language, Narration, Voice
from src.models.paper import Paper
from src.pipeline.paper_pipeline import PaperPipeline
from src.services.local_file_storage_service import LocalFileStorageService
from src.services.paper_library import PaperLibrary
from src.services.speech_service import Speech
from src.services.sqlite_metadata_service import SqliteMetadataService
from src.services.summary_service import Summary

NARRATION = Narration(Voice.ELARA, Language.ENGLISH)


def paper_with_id(identifier: str) -> Paper:
    return Paper(identifier, "Report", [], "", datetime(2025, 1, 1))


@pytest.fixture
def pipeline(tmp_path: Path) -> PaperPipeline:
    arxiv, pdf, summaries, speech = (MagicMock() for _ in range(4))
    arxiv.download_paper.side_effect = lambda paper, path: path.write_text(
        paper.arxiv_id
    )
    pdf.extract.side_effect = lambda path: path.read_text()
    summaries.summarize.return_value = Summary("summary", None)
    speech.generate_audio.return_value = Speech(b"audio", [])
    return PaperPipeline(
        arxiv,
        pdf,
        summaries,
        speech,
        tmp_path,
        LocalFileStorageService(tmp_path),
        SqliteMetadataService(tmp_path / "library.db"),
    )


def test_an_upload_id_from_outside_cannot_leave_its_folder() -> None:
    assert "/" not in paper_with_id("upload-/../../x").artifact_name


def test_papers_with_one_title_keep_their_own_files(pipeline: PaperPipeline) -> None:
    library = PaperLibrary(pipeline.metadata_service, pipeline.blob_service)
    ids = ("upload-one", "upload-two", "2501.00001", "2501.00002")
    for identifier in ids:
        paper = paper_with_id(identifier)
        if paper.is_upload:
            pipeline.save_upload("fred", paper, identifier.encode())
        pipeline.process_paper("fred", paper, NARRATION, MagicMock())

    for identifier in ids:
        result = library.read("fred", identifier)
        assert result and result.text == identifier


def test_every_artifact_reaches_the_store(pipeline: PaperPipeline) -> None:
    """Only uploaded files survive in Azure. Local storage skips this step."""
    stored: dict[str, bytes] = {}
    blobs = MagicMock()
    blobs.upload_file.side_effect = lambda path, local: stored.update(
        {path: local.read_bytes()}
    )
    pipeline.blob_service = blobs
    pipeline.process_paper(
        "fred", paper_with_id("2501.00001v2"), NARRATION, MagicMock()
    )

    assert stored == {
        "fred/arxiv-2501.00001/arxiv-2501.00001.pdf": b"2501.00001",
        "fred/arxiv-2501.00001/extracted/arxiv-2501.00001.md": b"2501.00001",
        "fred/arxiv-2501.00001/summaries/summary_arxiv-2501.00001.txt": b"summary",
        "fred/arxiv-2501.00001/audio/arxiv-2501.00001.mp3": b"audio",
        "fred/arxiv-2501.00001/board/arxiv-2501.00001.json": b"null",
    }


def test_failed_upload_stops_before_paid_work(pipeline: PaperPipeline) -> None:
    blobs = MagicMock()
    blobs.upload_file.side_effect = OSError("upload failed")
    pipeline.blob_service = blobs
    pipeline.summaries = summaries = MagicMock()
    paper = paper_with_id("2501.00001")
    with pytest.raises(OSError, match="upload failed"):
        pipeline.process_paper("fred", paper, NARRATION, MagicMock())

    summaries.summarize.assert_not_called()
    row = pipeline.metadata_service.get_paper("fred", paper.arxiv_id)
    assert row and row["status"] == "failed"


def test_final_save_failure_reaches_the_worker(pipeline: PaperPipeline) -> None:
    def save(owner: str, paper: Paper) -> None:
        if paper.status in {"completed", "failed"}:
            raise OSError(f"cannot save {paper.status}")

    metadata = MagicMock()
    metadata.upsert_paper.side_effect = save
    pipeline.metadata_service = metadata
    paper = paper_with_id("2501.00001")
    with pytest.raises(OSError, match="cannot save completed"):
        pipeline.process_paper("fred", paper, NARRATION, MagicMock())
    assert paper.status == "failed"
