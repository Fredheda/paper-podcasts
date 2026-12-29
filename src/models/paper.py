"""Data models for research papers."""

from dataclasses import dataclass
from datetime import datetime
from typing import Optional


@dataclass
class Author:
    name: str


@dataclass
class Paper:
    """A research paper from arXiv and where it is in the pipeline."""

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
    def cleaned_title(self) -> str:
        """The title as a file and directory name, at most 200 characters."""
        cleaned = self.title
        for char in '/\\:*?"<>|':
            cleaned = cleaned.replace(char, "_")
        return "_".join(cleaned.split())[:200]
