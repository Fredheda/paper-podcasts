"""Interface for durable artifact storage (PDF, extracted text, summary, audio).

backend/app/state.py picks the implementation once, by STORAGE_BACKEND:
BlobStorageService ("azure") or LocalFileStorageService ("local").
"""

from abc import ABC, abstractmethod
from pathlib import Path


class ArtifactStore(ABC):
    """Stores each paper's files under `<owner>/<name>/` as defined by PaperArtifacts."""

    @abstractmethod
    def upload_file(self, path: str, local_path: Path) -> None:
        """Copy the local file at `local_path` to `path`, replacing what is there."""

    @abstractmethod
    def download(self, path: str) -> bytes:
        """Return the full contents of `path`."""

    @abstractmethod
    def exists(self, path: str) -> bool:
        """Return whether `path` exists."""
