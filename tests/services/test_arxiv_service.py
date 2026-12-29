from collections.abc import Iterator
from datetime import datetime
from pathlib import Path

import pytest
import requests
from requests.adapters import BaseAdapter

from src.models.paper import Paper
from src.services import arxiv_service
from src.services.arxiv_service import ArxivService

PAPER = Paper("2501.00001", "A Title", [], "", datetime(2025, 1, 1))


class ScriptedArxiv(BaseAdapter):
    """Answers in place of the network and records what was asked."""

    def __init__(self, answer: requests.Response) -> None:
        super().__init__()
        self.answer = answer
        self.urls: list[str | None] = []
        self.timeouts: list[object] = []

    def send(self, request, stream=False, timeout=None, *_, **__):
        self.urls.append(request.url)
        self.timeouts.append(timeout)
        response = self.answer
        response.request, response.url = request, request.url or ""
        return response

    def close(self) -> None: ...


class Body:
    def __init__(self, *chunks: bytes) -> None:
        self.chunks = chunks

    def stream(self, *_: object, **__: object) -> Iterator[bytes]:
        yield from self.chunks

    def read(self, *_: object, **__: object) -> bytes:
        return b""

    def close(self) -> None: ...

    def release_conn(self) -> None: ...


def answer(status: int, headers: dict[str, str], *chunks: bytes) -> requests.Response:
    response = requests.Response()
    response.status_code = status
    response.headers.update(headers)
    response.raw = Body(*chunks)
    return response


def pdf(*chunks: bytes) -> requests.Response:
    return answer(200, {"Content-Type": "application/pdf"}, *chunks)


def service_with(
    answer: requests.Response,
) -> tuple[ArxivService, ScriptedArxiv]:
    service, network = ArxivService(), ScriptedArxiv(answer)
    service.session.mount("https://", network)
    return service, network


def test_downloads_the_pdf_with_a_time_limit(tmp_path: Path) -> None:
    service, network = service_with(pdf(b"%PDF", b"-1.7"))

    service.download_paper(PAPER, tmp_path / "a.pdf")

    assert (tmp_path / "a.pdf").read_bytes() == b"%PDF-1.7"
    assert network.urls == ["https://export.arxiv.org/pdf/2501.00001"]
    assert network.timeouts == [arxiv_service.TIMEOUT_SECONDS]


def test_search_has_a_time_limit() -> None:
    service, network = service_with(
        answer(200, {}, b'<feed xmlns="http://www.w3.org/2005/Atom"></feed>')
    )

    service.search_by_topic("rag", exact=True, max_results=1)

    assert network.timeouts == [arxiv_service.TIMEOUT_SECONDS]


def test_gives_up_on_an_endless_download(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(arxiv_service, "MAX_DOWNLOAD_SECONDS", -1)
    service, _ = service_with(pdf(b"%PDF"))

    with pytest.raises(TimeoutError):
        service.download_paper(PAPER, tmp_path / "a.pdf")


def test_a_web_page_is_not_taken_for_the_pdf(tmp_path: Path) -> None:
    """It would be summarised, at a cost, as if it were the paper."""
    service, _ = service_with(answer(200, {"Content-Type": "text/html"}, b"<html>"))

    with pytest.raises(ValueError):
        service.download_paper(PAPER, tmp_path / "a.pdf")
