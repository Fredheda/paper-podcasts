"""Searches arXiv and downloads papers."""

import time
from pathlib import Path
from typing import Any
from urllib.parse import quote

import arxiv
import requests

from ..models.paper import Author, Paper

SECONDS_BETWEEN_REQUESTS = 3.0  # What arXiv asks for
TIMEOUT_SECONDS = (10, 30)  # To connect, and between two pieces of an answer
MAX_DOWNLOAD_SECONDS = 120


class TimedSession(requests.Session):
    """Never waits without a limit. The arxiv library has no option for one."""

    def send(self, request: requests.PreparedRequest, **kwargs: Any):
        return super().send(request, **{**kwargs, "timeout": TIMEOUT_SECONDS})


class ArxivService:
    def __init__(self) -> None:
        self.last_request_time = 0.0
        self.session = TimedSession()
        self.client = arxiv.Client()
        self.client._session = self.session

    def _rate_limit(self) -> None:
        wait = self.last_request_time + SECONDS_BETWEEN_REQUESTS - time.time()
        if wait > 0:
            time.sleep(wait)
        self.last_request_time = time.time()

    def search_by_topic(self, topic: str, exact: bool, max_results: int) -> list[Paper]:
        """Search for the exact phrase by relevance, or broadly by newest first."""
        search = arxiv.Search(
            query=f'"{topic}"' if exact else topic,
            max_results=max_results,
            sort_by=arxiv.SortCriterion.Relevance
            if exact
            else arxiv.SortCriterion.SubmittedDate,
            sort_order=arxiv.SortOrder.Descending,
        )
        self._rate_limit()
        return [
            Paper(
                arxiv_id=result.entry_id.split("/")[-1],
                title=result.title,
                authors=[Author(name=author.name) for author in result.authors],
                abstract=result.summary,
                published=result.published,
            )
            for result in self.client.results(search)
        ]

    def download_paper(self, paper: Paper, pdf_path: Path) -> None:
        """Download the paper's PDF to `pdf_path`, whose folder must exist."""
        self._rate_limit()
        deadline = time.monotonic() + MAX_DOWNLOAD_SECONDS
        url = f"https://export.arxiv.org/pdf/{quote(paper.arxiv_id)}"
        with self.session.get(url, stream=True) as response:
            response.raise_for_status()
            content_type = response.headers.get("Content-Type", "")
            if not content_type.startswith("application/pdf"):
                raise ValueError(f"arXiv sent {content_type!r} instead of a PDF")
            with pdf_path.open("wb") as file:
                for chunk in response.iter_content(chunk_size=64 * 1024):
                    if time.monotonic() > deadline:
                        raise TimeoutError("The PDF download took too long")
                    file.write(chunk)
