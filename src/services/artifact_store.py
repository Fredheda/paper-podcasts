"""Interface for durable artifact storage (PDF, extracted text, summary, audio).

backend/app/state.py picks the implementation once, by STORAGE_BACKEND:
BlobStorageService ("azure") or LocalFileStorageService ("local").
"""

from abc import ABC, abstractmethod
from pathlib import Path


class ArtifactStore(ABC):
    """Stores each paper's files under `<owner>/<name>/` as defined by PaperArtifacts,
    and each owner's map of papers as `<owner>/map.json`."""

    @abstractmethod
    def upload_file(self, path: str, local_path: Path) -> None:
        """Copy the local file at `local_path` to `path`, replacing what is there."""

    @abstractmethod
    def download(self, path: str) -> bytes:
        """Return the full contents of `path`."""

    @abstractmethod
    def exists(self, path: str) -> bool:
        """Return whether `path` exists."""


def write_artifact(
    store: ArtifactStore, papers_dir: Path, path: str, data: bytes
) -> None:
    """Write `data` to the local disk, then persist it through the store."""
    local_path = papers_dir / path
    local_path.parent.mkdir(parents=True, exist_ok=True)
    local_path.write_bytes(data)
    store.upload_file(path, local_path)
