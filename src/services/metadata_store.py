"""Interface for paper metadata storage (status, listen state).

backend/app/state.py picks the implementation once, by STORAGE_BACKEND:
AzureSqlMetadataService ("azure") or SqliteMetadataService ("local"). Both
return the same row shape, with dates as datetime objects.
"""

from abc import ABC, abstractmethod
from datetime import datetime
from typing import Any, Optional

from ..models.paper import Paper


class MetadataStore(ABC):
    """CRUD for one paper's metadata row, keyed by owner and arxiv_id."""

    @abstractmethod
    def upsert_paper(self, owner: str, paper: Paper) -> None:
        """Insert or update one paper's metadata row."""

    @abstractmethod
    def get_paper(self, owner: str, arxiv_id: str) -> Optional[dict[str, Any]]:
        """Return one paper's row dict, or None if not found."""

    @abstractmethod
    def list_papers(self, owner: str) -> list[dict[str, Any]]:
        """Return the owner's paper rows, most recently updated first."""

    @abstractmethod
    def update_listen_status(
        self,
        owner: str,
        arxiv_id: str,
        listen_status: str,
        last_listened_at: Optional[datetime],
    ) -> None:
        """Persist a listened/unlistened change for one paper."""
