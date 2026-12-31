"""Tests for the paper chat agent: the real SDK client over a scripted API."""

from datetime import datetime
from typing import Any
from unittest.mock import create_autospec

import pytest

from src.models.paper import Author, Paper
from src.services.agent_session import AgentSessionError
from src.services.arxiv_service import ArxivService
from src.services.paper_chat_agent import (
    MAX_READS_PER_QUESTION,
    MAX_SEARCHES_PER_QUESTION,
    ChatTurn,
    PaperChatAgent,
    ReadingPaper,
    Retrying,
    SearchingArxiv,
    SearchingLibrary,
    SessionStarted,
    SuggestedPaper,
    SuggestedPapers,
)
from src.services.paper_library import ChatPaper, PaperLibrary
from tests.services.scripted_sessions import (
    NOW,
    ScriptedApi,
    idle,
    message,
    tool_call,
)

OWNER = "fred"
PAPERS = [ChatPaper("2501.00001", "Paper One", "Body of paper one.")]
NEW_PAPER = Paper(
    arxiv_id="2612.00001",
    title="New Paper",
    authors=[Author(name="Ada Lovelace")],
    abstract="About agents.",
    published=datetime(2026, 12, 30),
)
FIRST: list[ChatTurn] = [{"role": "user", "content": "What is it about?"}]
FOLLOW_UP: list[ChatTurn] = [
    *FIRST,
    {"role": "assistant", "content": "Testing."},
    {"role": "user", "content": "Why?"},
]


def _delta(text: str) -> dict[str, Any]:
    return {
        "type": "event_delta",
        "event_id": "sevt_msg",
        "delta": {
            "type": "content_delta",
            "index": 0,
            "content": {"type": "text", "text": text},
        },
    }


ANSWER = [_delta("Hel"), _delta("lo"), message("Hello there"), idle("end_turn")]


def _agent(api: ScriptedApi) -> PaperChatAgent:
    library = create_autospec(PaperLibrary, instance=True)
    library.catalogue.return_value = [{"arxiv_id": "2501.00001", "title": "Paper One"}]
    library.read.return_value = PAPERS[0]
    arxiv_service = create_autospec(ArxivService, instance=True)
    arxiv_service.search.return_value = [NEW_PAPER]
    arxiv_service.get_papers.return_value = [NEW_PAPER]
    return PaperChatAgent(
        api.client(), library, arxiv_service, agent_id="agent_1", environment_id="env_1"
    )


def test_first_question_sends_the_papers_and_streams_the_whole_answer():
    api = ScriptedApi(ANSWER)

    items = list(_agent(api).stream_answer(OWNER, PAPERS, FIRST))

    assert items[0] == SessionStarted("sesn_new")
    # The deltas stopped early; the rest comes from the complete message.
    assert items[1:] == ["Hel", "lo", " there\n\n"]
    assert api.calls == ["stream", "send"]
    session_id, content = api.sent[0]
    assert session_id == "sesn_new"
    assert content[0]["source"]["data"] == "Body of paper one."
    assert content[1] == {"type": "text", "text": "What is it about?"}


def test_without_selected_papers_the_agent_reads_them_from_the_library():
    reads = [
        tool_call(number, "read_paper", arxiv_id="2501.00001")
        for number in range(1, MAX_READS_PER_QUESTION + 2)
    ]
    api = ScriptedApi(
        [tool_call(0, "list_library"), *reads, idle("requires_action"), *ANSWER]
    )

    items = list(_agent(api).stream_answer(OWNER, [], FIRST))

    assert items == [
        SessionStarted("sesn_new"),
        SearchingLibrary(),
        *[ReadingPaper("Paper One")] * MAX_READS_PER_QUESTION,
        "Hel",
        "lo",
        " there\n\n",
    ]
    assert api.answered == [None, "sevt_tool_0", *(read["id"] for read in reads)]
    question, catalogue, first_paper, *_, one_too_many = [
        content[0] for _, content in api.sent
    ]
    assert question["text"] == "What is it about?"
    assert "Paper One" in catalogue["text"]
    assert first_paper["source"]["data"] == "Body of paper one."
    assert one_too_many["type"] == "text"


def test_searches_are_limited_and_only_papers_that_arxiv_knows_are_suggested():
    searches = [
        tool_call(number, "search_arxiv", query="abs:agent", days=14)
        for number in range(MAX_SEARCHES_PER_QUESTION + 1)
    ]
    suggestion = tool_call(
        9,
        "suggest_papers",
        papers=[
            {"arxiv_id": "2612.00001", "reason": "It fits."},
            {"arxiv_id": "2612.99999", "reason": "It does not exist."},
        ],
    )
    api = ScriptedApi([*searches, suggestion, idle("requires_action"), *ANSWER])

    items = list(_agent(api).stream_answer(OWNER, [], FIRST))

    assert items[1:-3] == [
        *[SearchingArxiv()] * len(searches),
        SuggestedPapers([SuggestedPaper(NEW_PAPER, "It fits.")]),
    ]
    *_, last_search, one_too_many, _ = [content[0]["text"] for _, content in api.sent]
    assert "New Paper" in last_search
    assert "New Paper" not in one_too_many


@pytest.mark.parametrize(
    ("papers", "metadata"),
    [(PAPERS, {"owner": OWNER, "papers": "2501.00001"}), ([], {"owner": OWNER})],
    ids=["selected-papers", "whole-library"],
)
def test_follow_up_sends_only_the_question_to_the_same_session(papers, metadata):
    api = ScriptedApi(ANSWER, session={"metadata": metadata})

    items = list(_agent(api).stream_answer(OWNER, papers, FOLLOW_UP, "sesn_old"))

    assert "".join(str(item) for item in items).strip() == "Hello there"
    assert api.created == []
    assert api.sent == [("sesn_old", [{"type": "text", "text": "Why?"}])]


@pytest.mark.parametrize(
    "session",
    [
        {"agent": {"id": "agent_of_something_else"}},
        {"metadata": {"owner": OWNER, "papers": "2501.00002"}},
        {"metadata": {"owner": "a friend", "papers": "2501.00001"}},
    ],
    ids=["other-agent", "other-papers", "other-owner"],
)
def test_a_session_that_does_not_fit_is_replaced_with_the_history(session):
    api = ScriptedApi(ANSWER, session=session)

    items = list(_agent(api).stream_answer(OWNER, PAPERS, FOLLOW_UP, "sesn_old"))

    assert items[0] == SessionStarted("sesn_new")
    session_id, content = api.sent[0]
    assert session_id == "sesn_new"
    assert content[0]["type"] == "document"
    assert "assistant: Testing." in content[1]["text"]
    assert content[1]["text"].endswith("Why?")


@pytest.mark.parametrize(
    "events",
    [[_delta("Hel")], [idle("retries_exhausted")]],
    ids=["dropped-stream", "retries-exhausted"],
)
def test_an_unfinished_answer_is_an_error(events):
    with pytest.raises(AgentSessionError):
        list(_agent(ScriptedApi(events)).stream_answer(OWNER, PAPERS, FIRST))


def test_a_retry_is_announced_and_the_final_error_names_its_cause():
    def error(status: str) -> dict[str, Any]:
        return {
            "type": "session.error",
            "id": f"sevt_{status}",
            "processed_at": NOW,
            "error": {
                "type": "billing_error",
                "message": "No credit",
                "retry_status": {"type": status},
            },
        }

    api = ScriptedApi(
        [error("retrying"), error("exhausted"), idle("retries_exhausted")]
    )
    items = _agent(api).stream_answer(OWNER, PAPERS, FIRST)

    assert next(items) == SessionStarted("sesn_new")
    assert next(items) == Retrying()
    with pytest.raises(AgentSessionError) as raised:
        next(items)
    assert raised.value.error_type == "billing_error"
