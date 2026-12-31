"""Tests for the map of papers: the real SDK client over a scripted API."""

import json
from pathlib import Path
from threading import Thread
from time import sleep
from typing import Any
from unittest.mock import create_autospec

import httpx2
from anthropic import Anthropic

from src.services.local_file_storage_service import LocalFileStorageService
from src.services.paper_library import ChatPaper, PaperLibrary
from src.services.paper_map_service import PaperMapService


def _paper(arxiv_id: str, title: str) -> dict[str, Any]:
    return {
        "arxiv_id": arxiv_id,
        "title": title,
        "abstract": "",
        "listen_status": "unlistened",
    }


def _relation(source: str, target: str) -> dict[str, str]:
    return {"source": source, "target": target, "kind": "builds_on", "reason": "It is."}


def _answer(answer: dict[str, Any]) -> httpx2.Response:
    message = {
        "id": "msg_1",
        "type": "message",
        "role": "assistant",
        "model": "claude-opus-5-6",
        "content": [],
        "stop_reason": None,
        "stop_sequence": None,
        "usage": {"input_tokens": 1, "output_tokens": 1},
    }
    events = [
        {"type": "message_start", "message": message},
        {
            "type": "content_block_start",
            "index": 0,
            "content_block": {"type": "text", "text": ""},
        },
        {
            "type": "content_block_delta",
            "index": 0,
            "delta": {"type": "text_delta", "text": json.dumps(answer)},
        },
        {"type": "content_block_stop", "index": 0},
        {
            "type": "message_delta",
            "delta": {"stop_reason": "end_turn", "stop_sequence": None},
            "usage": {"output_tokens": 1},
        },
        {"type": "message_stop"},
    ]
    body = "".join(f"event: {e['type']}\ndata: {json.dumps(e)}\n\n" for e in events)
    return httpx2.Response(
        200, text=body, headers={"content-type": "text/event-stream"}
    )


def test_a_map_is_paid_for_only_when_the_papers_change(tmp_path: Path) -> None:
    """Also when Claude forgets a paper or makes one up."""
    requests: list[dict[str, Any]] = []

    def api(request: httpx2.Request) -> httpx2.Response:
        requests.append(json.loads(request.content))
        return _answer(
            {
                "topics": [
                    {
                        "name": "Agents",
                        "papers": [
                            {"arxiv_id": "1", "label": "One"},
                            {"arxiv_id": "9", "label": "Made up"},
                        ],
                    }
                ],
                "relations": [_relation("2", "1"), _relation("9", "1")],
            }
        )

    library = create_autospec(PaperLibrary, instance=True)
    library.catalogue.return_value = [_paper("1", "Attention Is All You Need")]
    library.read.side_effect = lambda _owner, arxiv_id: ChatPaper(
        arxiv_id, "", "As shown in Attention is all\nyou need [1]"
    )
    service = PaperMapService(
        Anthropic(
            api_key="test",
            http_client=httpx2.Client(transport=httpx2.MockTransport(api)),
        ),
        library,
        LocalFileStorageService(tmp_path),
        tmp_path,
    )

    service.get("fred")
    assert not requests, "One paper has nothing to relate to"

    library.catalogue.return_value += [_paper("2", "Second")]
    drawn = service.get("fred")
    assert service.get("fred") == drawn
    assert len(requests) == 1
    sent = json.loads(requests[0]["messages"][0]["content"])
    assert sent["mentions"] == [{"paper": "2", "mentions": "1"}]
    placed = [paper.arxiv_id for topic in drawn.topics for paper in topic.papers]
    assert placed == ["1", "2"]
    assert [(r.source, r.target) for r in drawn.relations] == [("2", "1")]

    library.catalogue.return_value += [_paper("3", "Third")]
    assert service.get("fred", more_coming=True) == drawn
    assert len(requests) == 1
    service.get("fred")
    assert len(requests) == 2

    service.get("fred", redraw=True)
    assert len(requests) == 3
    impatient = Thread(target=service.get, args=("fred",), kwargs={"redraw": True})
    with service._locks["fred"]:  # As while a drawing runs
        impatient.start()
        sleep(0.2)
    impatient.join()
    assert len(requests) == 3
