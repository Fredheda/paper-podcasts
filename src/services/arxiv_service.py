"""Searches arXiv and downloads papers."""

from pathlib import Path
from threading import Lock

import arxiv

from ..models.paper import Author, Paper

SECONDS_BETWEEN_REQUESTS = 3.0  # What arXiv asks for


class ArxivService:
    def __init__(self) -> None:
        self.client = arxiv.Client(delay_seconds=SECONDS_BETWEEN_REQUESTS)
        # The client tracks its last request internally. Serialize iteration
        # across search requests and workers so they share that delay.
        self._lock = Lock()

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
        with self._lock:
            results = list(self.client.results(search))
        return [
            Paper(
                arxiv_id=result.entry_id.split("/")[-1],
                title=result.title,
                authors=[Author(name=author.name) for author in result.authors],
                abstract=result.summary,
                published=result.published,
            )
            for result in results
        ]

    def download_paper(self, paper: Paper, pdf_path: Path) -> None:
        """Download the paper's PDF to `pdf_path`, whose folder must exist."""
        with self._lock:
            result = next(self.client.results(arxiv.Search(id_list=[paper.arxiv_id])))
        result.download_pdf(dirpath=str(pdf_path.parent), filename=pdf_path.name)
