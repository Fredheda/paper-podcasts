"""Data models for research papers."""

from dataclasses import dataclass
from datetime import datetime
from typing import Optional
from urllib.parse import quote

UPLOAD_PREFIX = "upload-"


@dataclass
class Author:
    name: str


@dataclass
class Paper:
    """A paper from arXiv, or an uploaded PDF, and where it is in the pipeline."""

    arxiv_id: str
    title: str
    authors: list[Author]
    abstract: str
    published: datetime
    status: str = "new"  # A state of PaperWorkflow
    listen_status: str = "unlistened"  # or "listened"
    last_listened_at: Optional[datetime] = None

    def __post_init__(self) -> None:
        """Drop the version suffix ("2301.12345v2" -> "2301.12345")."""
        self.arxiv_id = self.arxiv_id.split("v")[0]

    @property
    def is_upload(self) -> bool:
        return self.arxiv_id.startswith(UPLOAD_PREFIX)

    @property
    def artifact_name(self) -> str:
        """Stable across title changes and unique for papers with the same title."""
        key = quote(self.arxiv_id, safe="")
        return key if self.is_upload else f"arxiv-{key}"
