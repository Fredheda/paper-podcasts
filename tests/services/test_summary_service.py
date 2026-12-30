"""Tests for the summary service: the real SDK client over a scripted API."""

import json
from datetime import datetime
from typing import Any
from unittest.mock import create_autospec

from src.models.narration import Language
from src.models.paper import Author, Paper
from src.services.paper_library import ChatPaper, PaperLibrary
from src.services.summary_service import (
    FALLBACK_MODEL,
    MAX_READS,
    Summary,
    SummaryService,
)
from tests.services.scripted_sessions import ScriptedApi, idle, message, tool_call

PAPER = Paper(
    "2501.00001", "New Paper", [Author("Ada Lovelace")], "", datetime(2025, 1, 1)
)
SUMMARY = [message("<p>Summary</p>"), idle("end_turn")]


def _library() -> Any:
    library = create_autospec(PaperLibrary, instance=True)
    library.catalogue.return_value = [
        {"arxiv_id": "2501.00002", "title": "Old Paper"},
    ]
    library.read.return_value = ChatPaper("2501.00002", "Old Paper", "Old body.")
    return library


def _summarize(api: ScriptedApi, library: PaperLibrary) -> Summary:
    service = SummaryService(api.client(), library, "agent_1", "env_1")
    return service.summarize("fred", PAPER, "New body.", Language.GERMAN)


def test_the_agent_reads_library_papers_and_only_its_last_text_is_the_summary():
    reads = [
        tool_call(number, "read_paper", arxiv_id="2501.00002")
        for number in range(MAX_READS + 1)
    ]
    api = ScriptedApi(
        [message("Let me look."), *reads, idle("requires_action"), *SUMMARY]
    )

    assert _summarize(api, _library()).html == "<p>Summary</p>"

    question, first_paper, *_, one_too_many = [content for _, content in api.sent]
    assert question[0]["source"]["data"] == "New body."
    assert "Old Paper" in question[1]["text"]
    assert "in German" in question[1]["text"]
    assert first_paper[0]["source"]["data"] == "Old body."
    assert one_too_many[0]["type"] == "text"


def test_an_upload_gets_no_invented_publication_date():
    api = ScriptedApi(SUMMARY)
    service = SummaryService(api.client(), _library(), "agent_1", "env_1")
    upload = Paper("upload-1", "My Thesis", [], "", datetime(2026, 12, 30))

    service.summarize("fred", upload, "Body.", Language.ENGLISH)

    [(_, question)] = api.sent
    assert "2026" not in question[1]["text"]


def test_a_refused_paper_is_summarized_by_the_fallback_model():
    refused = {
        **idle("end_turn"),
        "stop_details": {"type": "refusal", "category": "cyber"},
    }
    api = ScriptedApi([message("<p>Half"), refused], SUMMARY)

    assert _summarize(api, _library()).html == "<p>Summary</p>"

    assert api.created[0]["agent"] == "agent_1"
    assert api.created[1]["agent"]["model"]["id"] == FALLBACK_MODEL


def test_a_library_paper_that_cannot_be_read_does_not_stop_the_summary():
    library = _library()
    library.read.side_effect = RuntimeError("storage down")
    api = ScriptedApi(
        [
            tool_call(1, "read_paper", arxiv_id="2501.00002"),
            idle("requires_action"),
            *SUMMARY,
        ]
    )

    assert _summarize(api, library).html == "<p>Summary</p>"


def test_a_broken_whiteboard_costs_neither_the_summary_nor_the_good_steps():
    good = {"section": 0, "cue": "a", "shape": "text", "x": 1, "y": 1, "text": "A"}
    steps = [good, {**good, "x": 9000}, {**good, "section": 7}]
    board = json.dumps({"sections": ["1. One"], "steps": steps})

    def summarize(answer: str) -> Summary:
        return _summarize(ScriptedApi([message(answer), idle("end_turn")]), _library())

    summary = summarize(f"<p>Summary</p>\n<board>{board}</board>")
    assert summary.html.strip() == "<p>Summary</p>"
    assert summary.board and len(summary.board.steps) == 1

    assert summarize("<p>Summary</p><board>{oops") == Summary("<p>Summary</p>", None)
