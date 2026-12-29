"""Searches arXiv and downloads papers."""

import time
from pathlib import Path

import arxiv

from ..models.paper import Author, Paper

SECONDS_BETWEEN_REQUESTS = 3.0  # What arXiv asks for


class ArxivService:
    def __init__(self) -> None:
        self.last_request_time = 0.0
        self.client = arxiv.Client()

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
        result = next(self.client.results(arxiv.Search(id_list=[paper.arxiv_id])))
        result.download_pdf(dirpath=str(pdf_path.parent), filename=pdf_path.name)
