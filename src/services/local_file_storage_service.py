"""The "local" ArtifactStore: the folder the pipeline writes to."""

from pathlib import Path

from .artifact_store import ArtifactStore


class LocalFileStorageService(ArtifactStore):
    def __init__(self, root_dir: Path) -> None:
        self.root_dir = root_dir

    def upload_file(self, path: str, local_path: Path) -> None:
        """Nothing to do: `write_artifact` already wrote the file under `root_dir`."""

    def download(self, path: str) -> bytes:
        return (self.root_dir / path).read_bytes()

    def exists(self, path: str) -> bool:
        return (self.root_dir / path).exists()
