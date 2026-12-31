"""Scripted stand-ins for the services that need the network.

Keywords in the paper's title or the question choose the behaviour, so a
browser test needs no wiring of its own.
"""

import threading
from collections.abc import Iterator, Sequence
from dataclasses import asdict
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

from src.models.board import Board
from src.models.narration import Language, Narration
from src.models.paper import Author, Paper
from src.models.paper_map import PaperMap
from src.services.arxiv_service import ArxivService
from src.services.paper_chat_agent import (
    ChatTurn,
    ChatUpdate,
    PaperChatAgent,
    ReadingPaper,
    Retrying,
    SearchingArxiv,
    SearchingLibrary,
    SessionStarted,
    SuggestedPaper,
    SuggestedPapers,
)
from src.services.paper_library import ChatPaper
from src.services.paper_map_service import PaperMapService
from src.services.speech_service import Speech, SpeechService, html_to_speech_text
from src.services.summary_service import Summary, SummaryService
from src.services.whiteboard import DrawingStarted

from .media import make_mp3, make_pdf

SUMMARY_HTML = (
    "<h2>Scripted summary</h2>"
    "<p>This paper is a fixture.</p>"
    "<ul><li>Point one</li><li>Point two</li></ul>"
    "<script>window.__summary_script_ran = true</script>"
)
BOARD = Board.model_validate(
    {
        "sections": ["1. Fixture", "2. Points"],
        "steps": [
            {
                "section": 0,
                "cue": "is a fixture",
                "shape": "text",
                "x": 400,
                "y": 250,
                "text": "Drawn fixture",
            },
            {
                "section": 1,
                "cue": "Point two",
                "shape": "chart",
                "kind": "bars",
                "x": 100,
                "y": 100,
                "width": 500,
                "height": 350,
                "labels": ["Before", "After"],
                "values": [26.4, 28.4],
            },
            {
                "section": 1,
                "cue": "Point two",
                "shape": "sketch",
                "x": 700,
                "y": 250,
                "paths": [""],
            },
            {
                "section": 1,
                "cue": "Point two",
                "shape": "picture",
                "name": "trophy",
                "x": 700,
                "y": 250,
                "label": "Best so far",
            },
        ],
    }
)
SECONDS_PER_CHARACTER = 0.1
PAPERS = {
    "2501.00001": "Scripted Paper One",
    "2501.00002": "FAIL Scripted Paper Two",  # Its summary fails
    "2501.00003": "HOLD Scripted Paper Three",  # Its summary waits for the gate
}
GATE_TIMEOUT_SECONDS = 30.0

gate = threading.Event()
chat_requests: list[dict[str, Any]] = []


def _search_by_topic(*_: object, **__: object) -> list[Paper]:
    return [
        Paper(
            arxiv_id=arxiv_id,
            title=title,
            authors=[Author(name="Ada Lovelace")],
            abstract=f"Abstract of {title}.",
            published=datetime(2025, 1, 1),
        )
        for arxiv_id, title in PAPERS.items()
    ]


def _download_paper(_: ArxivService, paper: Paper, pdf_path: Path) -> None:
    pdf_path.write_bytes(make_pdf([paper.title, *["Body text of the fixture."] * 25]))


def _summarize(
    _: SummaryService, _owner: str, paper: Paper, content: str, language: Language
) -> Summary:
    if "HOLD" in paper.title:
        gate.wait(timeout=GATE_TIMEOUT_SECONDS)
    if "FAIL" in paper.title:
        raise RuntimeError("scripted summary failure")
    return Summary(f"{SUMMARY_HTML}<p>Written in {language.name}.</p>", BOARD)


def _generate_audio(_: SpeechService, summary: str, narration: Narration) -> Speech:
    text = f"{html_to_speech_text(summary)}Read by {narration.voice.name}."
    return Speech(
        make_mp3(), [(c, i * SECONDS_PER_CHARACTER) for i, c in enumerate(text)]
    )


def _stream_answer(
    agent: PaperChatAgent,
    owner: str,
    papers: Sequence[ChatPaper],
    messages: Sequence[ChatTurn],
    session_id: Optional[str] = None,
) -> Iterator[ChatUpdate]:
    chat_requests.append(
        {
            "papers": [asdict(paper) for paper in papers],
            "messages": messages,
            "session_id": session_id,
        }
    )
    question = messages[-1]["content"]
    if session_id is None:
        yield SessionStarted("sesn_e2e")
    if "new for me" in question:
        yield SearchingArxiv()
        yield SuggestedPapers(
            [
                SuggestedPaper(paper, f"Reason for {paper.title}.")
                for paper in _search_by_topic()
                if "FAIL" not in paper.title
            ]
        )
        yield "Two papers fit."
        return
    if not papers:
        yield SearchingLibrary()
        for entry in agent.library.catalogue(owner):
            if paper := agent.library.read(owner, entry["arxiv_id"]):
                yield ReadingPaper(paper.title)
                gate.wait(timeout=GATE_TIMEOUT_SECONDS)
                yield f"Found: {paper.text} ![leak](https://planted.invalid/?q=chat) "
    yield "First chunk. "
    if "slow" in question:
        yield Retrying()
        gate.wait(timeout=GATE_TIMEOUT_SECONDS)
    if "boom" in question and len(chat_requests) == 1:
        raise RuntimeError(
            "scripted stream failure: key sk-ant-PLANTEDKEY1234 "
            "at https://planted.invalid/v1/chat"
        )
    if "draw" in question:
        yield DrawingStarted("Before and after")
        yield from (step.model_copy(update={"section": 0}) for step in BOARD.steps)
    yield "Second chunk. "
    yield "Third chunk."


def _draw(
    _: PaperMapService, papers: list[dict[str, Any]], _mentions: list[dict[str, str]]
) -> PaperMap:
    ids = [paper["arxiv_id"] for paper in papers]
    return PaperMap.model_validate(
        {
            "topics": [
                {
                    "name": "Fixtures",
                    "papers": [{"arxiv_id": id_, "label": f"No. {id_}"} for id_ in ids],
                }
            ],
            "relations": [
                {
                    "source": max(ids),
                    "target": min(ids),
                    "kind": "builds_on",
                    "reason": "The later fixture extends the earlier one.",
                }
            ],
        }
    )


def install_fakes() -> None:
    fakes: list[tuple[type, str, Any]] = [
        (ArxivService, "search_by_topic", _search_by_topic),
        (ArxivService, "download_paper", _download_paper),
        (SummaryService, "summarize", _summarize),
        (SpeechService, "generate_audio", _generate_audio),
        (PaperChatAgent, "stream_answer", _stream_answer),
        (PaperMapService, "_draw", _draw),
    ]
    for cls, name, fake in fakes:
        setattr(cls, name, fake)
