from pathlib import Path
from unittest.mock import MagicMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.app.routes import library
from backend.app.state import state
from src.services.local_file_storage_service import LocalFileStorageService


def test_seeking_in_audio_from_a_title_based_folder(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    metadata = MagicMock()
    metadata.get_paper.return_value = {"cleaned_title": "Old_Title"}
    monkeypatch.setattr(state, "metadata_service", metadata, raising=False)
    monkeypatch.setattr(
        state, "blob_service", LocalFileStorageService(tmp_path), raising=False
    )
    audio = tmp_path / "fred/Old_Title/audio/Old_Title.mp3"
    audio.parent.mkdir(parents=True)
    audio.write_bytes(b"0123456789")
    app = FastAPI()
    app.include_router(library.router)
    client = TestClient(app)
    url = "/api/library/2501.00001/audio"
    headers = {"X-MS-CLIENT-PRINCIPAL-ID": "fred"}

    suffix = client.get(url, headers={**headers, "Range": "bytes=-3"})
    assert suffix.status_code == 206
    assert suffix.headers["content-range"] == "bytes 7-9/10"
    assert suffix.content == b"789"

    past_end = client.get(url, headers={**headers, "Range": "bytes=10-"})
    assert past_end.status_code == 416
    assert past_end.headers["content-range"] == "bytes */10"
