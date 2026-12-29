"""Tests for the summary service: the real SDK client over a scripted API."""

from datetime import datetime
from typing import Any
from unittest.mock import create_autospec

from src.models.paper import Author, Paper
from src.services.paper_library import ChatPaper, PaperLibrary
from src.services.summary_service import FALLBACK_MODEL, MAX_READS, SummaryService
from tests.services.scripted_sessions import ScriptedApi, idle, message, tool_call

PAPER = Paper(
    "2501.00001", "New Paper", [Author("Ada Lovelace")], "", datetime(2025, 1, 1)
)
SUMMARY = [message("<p>Summary</p>"), idle("end_turn")]


def _library() -> Any:
    library = create_autospec(PaperLibrary, instance=True)
    library.catalogue.return_value = [
        {"arxiv_id": "2501.00001", "title": "New Paper"},
        {"arxiv_id": "2501.00002", "title": "Old Paper"},
    ]
    library.read.return_value = ChatPaper("2501.00002", "Old Paper", "Old body.")
    return library


def _summarize(api: ScriptedApi, library: PaperLibrary) -> str:
    service = SummaryService(api.client(), library, "agent_1", "env_1")
    return service.summarize(PAPER, "New body.")


def test_the_agent_reads_library_papers_and_only_its_last_text_is_the_summary():
    reads = [
        tool_call(number, "read_paper", arxiv_id="2501.00002")
        for number in range(MAX_READS + 1)
    ]
    api = ScriptedApi(
        [message("Let me look."), *reads, idle("requires_action"), *SUMMARY]
    )

    assert _summarize(api, _library()) == "<p>Summary</p>"

    question, first_paper, *_, one_too_many = [content for _, content in api.sent]
    assert question[0]["source"]["data"] == "New body."
    assert "Old Paper" in question[1]["text"]
    # A paper reprocessed after a failed save must not be compared with itself.
    assert "2501.00001" not in question[1]["text"]
    assert first_paper[0]["source"]["data"] == "Old body."
    assert one_too_many[0]["type"] == "text"


def test_a_refused_paper_is_summarized_by_the_fallback_model():
    refused = {
        **idle("end_turn"),
        "stop_details": {"type": "refusal", "category": "cyber"},
    }
    api = ScriptedApi([message("<p>Half"), refused], SUMMARY)

    assert _summarize(api, _library()) == "<p>Summary</p>"

    assert api.created[0]["agent"] == "agent_1"
    assert api.created[1]["agent"]["model"]["id"] == FALLBACK_MODEL


def test_a_paper_is_summarized_when_the_library_cannot_be_read():
    library = _library()
    library.catalogue.side_effect = RuntimeError("database paused")
    library.read.side_effect = RuntimeError("storage down")
    api = ScriptedApi(
        [
            tool_call(1, "read_paper", arxiv_id="2501.00002"),
            idle("requires_action"),
            *SUMMARY,
        ]
    )

    assert _summarize(api, library) == "<p>Summary</p>"
