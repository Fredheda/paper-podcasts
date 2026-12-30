"""The finished papers in one person's library, as the agents read them."""

from dataclasses import dataclass
from typing import Any, Optional

from ..models.artifacts import PaperArtifacts
from .artifact_store import ArtifactStore
from .metadata_store import MetadataStore


@dataclass(frozen=True)
class ChatPaper:
    arxiv_id: str
    title: str
    text: str


class PaperLibrary:
    def __init__(self, metadata: MetadataStore, artifacts: ArtifactStore) -> None:
        self._metadata = metadata
        self._artifacts = artifacts

    def catalogue(self, owner: str) -> list[dict[str, Any]]:
        """What describes each finished paper, without its text."""
        return [
            {
                key: row[key]
                for key in ("arxiv_id", "title", "abstract", "listen_status")
            }
            for row in self._metadata.list_papers(owner)
            if row["status"] == "completed"
        ]

    def read(self, owner: str, arxiv_id: str) -> Optional[ChatPaper]:
        """One paper with its extracted text, or None when there is none."""
        row = self._metadata.get_paper(owner, arxiv_id)
        if row is None:
            return None
        path = PaperArtifacts(owner, row["cleaned_title"]).extract
        if not self._artifacts.exists(path):
            return None
        text = self._artifacts.download(path).decode("utf-8")
        return ChatPaper(arxiv_id=arxiv_id, title=row["title"], text=text)
