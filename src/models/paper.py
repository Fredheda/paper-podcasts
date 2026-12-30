"""Data models for research papers."""

from dataclasses import dataclass
from datetime import datetime
from typing import Optional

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
    def cleaned_title(self) -> str:
        """The paper's file and directory name, at most 200 characters.

        The title, but the ID for an upload: two reports can have the same title.
        """
        if self.is_upload:
            return self.arxiv_id
        cleaned = self.title
        for char in '/\\:*?"<>|':
            cleaned = cleaned.replace(char, "_")
        return "_".join(cleaned.split())[:200]
