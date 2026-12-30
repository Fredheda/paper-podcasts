"""The "local" MetadataStore: a SQLite database.

Same `papers` table as backend/sql/schema.sql (Azure SQL). SQLite has no date
type and stores dates as text, so `_row_to_dict` turns them back into datetimes.
"""

import json
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

from ..models.paper import Paper
from .metadata_store import MetadataStore

_DATETIME_COLUMNS = {"published", "last_listened_at", "created_at", "updated_at"}

_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS papers (
    owner TEXT NOT NULL,
    arxiv_id TEXT NOT NULL,
    cleaned_title TEXT NOT NULL,
    title TEXT NOT NULL,
    authors TEXT NOT NULL,
    abstract TEXT NOT NULL,
    published TEXT NOT NULL,
    status TEXT NOT NULL,
    listen_status TEXT NOT NULL DEFAULT 'unlistened',
    last_listened_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (owner, arxiv_id)
);
"""


class SqliteMetadataService(MetadataStore):
    """CRUD for the `papers` table in a local SQLite database."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(_SCHEMA_SQL)
            conn.commit()
        finally:
            conn.close()

    def _row_to_dict(self, row: sqlite3.Row) -> dict[str, Any]:
        result = dict(row)
        for column in _DATETIME_COLUMNS:
            if result.get(column):
                result[column] = datetime.fromisoformat(result[column])
        return result

    def upsert_paper(self, owner: str, paper: Paper) -> None:
        """Insert or update one paper's metadata row, keyed by owner and arxiv_id."""
        authors_json = json.dumps([{"name": a.name} for a in paper.authors])
        last_listened_at = (
            paper.last_listened_at.isoformat() if paper.last_listened_at else None
        )
        published = paper.published.isoformat()
        now = datetime.now().isoformat()

        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                """
                INSERT INTO papers
                    (owner, arxiv_id, cleaned_title, title, authors, abstract,
                     published, status, listen_status, last_listened_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(owner, arxiv_id) DO UPDATE SET
                    cleaned_title = excluded.cleaned_title,
                    title = excluded.title,
                    authors = excluded.authors,
                    abstract = excluded.abstract,
                    published = excluded.published,
                    status = excluded.status,
                    listen_status = excluded.listen_status,
                    last_listened_at = excluded.last_listened_at,
                    updated_at = excluded.updated_at
                """,
                (
                    owner,
                    paper.arxiv_id,
                    paper.cleaned_title,
                    paper.title,
                    authors_json,
                    paper.abstract,
                    published,
                    paper.status,
                    paper.listen_status,
                    last_listened_at,
                    now,
                    now,
                ),
            )
            conn.commit()
        finally:
            conn.close()

    def get_paper(self, owner: str, arxiv_id: str) -> Optional[dict[str, Any]]:
        """Return one paper's row dict, or None if not found."""
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        try:
            row = conn.execute(
                "SELECT * FROM papers WHERE owner = ? AND arxiv_id = ?",
                (owner, arxiv_id),
            ).fetchone()
            return self._row_to_dict(row) if row is not None else None
        finally:
            conn.close()

    def list_papers(self, owner: str) -> list[dict[str, Any]]:
        """Return the owner's paper rows, most recently updated first."""
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        try:
            rows = conn.execute(
                "SELECT * FROM papers WHERE owner = ? ORDER BY updated_at DESC",
                (owner,),
            ).fetchall()
            return [self._row_to_dict(row) for row in rows]
        finally:
            conn.close()

    def update_listen_status(
        self,
        owner: str,
        arxiv_id: str,
        listen_status: str,
        last_listened_at: Optional[datetime],
    ) -> None:
        """Persist a listened/unlistened change for one paper."""
        conn = sqlite3.connect(self.db_path)
        try:
            conn.execute(
                "UPDATE papers SET listen_status = ?, last_listened_at = ?, "
                "updated_at = ? WHERE owner = ? AND arxiv_id = ?",
                (
                    listen_status,
                    last_listened_at.isoformat() if last_listened_at else None,
                    datetime.now().isoformat(),
                    owner,
                    arxiv_id,
                ),
            )
            conn.commit()
        finally:
            conn.close()
