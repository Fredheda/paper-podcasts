"""Tests for the paper chat agent: the real SDK client over a scripted API."""

import json
from typing import Any
from unittest.mock import create_autospec

import httpx2
import pytest
from anthropic import Anthropic

from src.services.paper_chat_agent import (
    MAX_READS_PER_QUESTION,
    ChatSessionError,
    ChatTurn,
    PaperChatAgent,
    ReadingPaper,
    Retrying,
    SearchingLibrary,
    SessionStarted,
)
from src.services.paper_library import ChatPaper, PaperLibrary

NOW = "2026-12-25T00:00:00Z"
PAPERS = [ChatPaper("2501.00001", "Paper One", "Body of paper one.")]
FIRST: list[ChatTurn] = [{"role": "user", "content": "What is it about?"}]
FOLLOW_UP: list[ChatTurn] = [
    *FIRST,
    {"role": "assistant", "content": "Testing."},
    {"role": "user", "content": "Why?"},
]


def _idle(reason: str) -> dict[str, Any]:
    return {
        "type": "session.status_idle",
        "id": "sevt_idle",
        "processed_at": NOW,
        "stop_reason": {"type": reason},
    }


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


def _message(text: str) -> dict[str, Any]:
    return {
        "type": "agent.message",
        "id": "sevt_msg",
        "processed_at": NOW,
        "content": [{"type": "text", "text": text}],
    }


def _tool_call(number: int, name: str, **tool_input: str) -> dict[str, Any]:
    return {
        "type": "agent.custom_tool_use",
        "id": f"sevt_tool_{number}",
        "name": name,
        "input": tool_input,
        "processed_at": NOW,
        "evaluated_permission": "allow",
    }


ANSWER = [_delta("Hel"), _delta("lo"), _message("Hello there"), _idle("end_turn")]


class _ScriptedApi:
    def __init__(
        self, events: list[dict[str, Any]], session: dict[str, Any] | None = None
    ) -> None:
        self.events = events
        self.session = {
            "id": "sesn_old",
            "agent": {"id": "agent_1"},
            "metadata": {"papers": "2501.00001"},
            **(session or {}),
        }
        self.created: list[dict[str, Any]] = []
        self.sent: list[tuple[str, list[dict[str, Any]]]] = []
        self.answered: list[str | None] = []
        self.calls: list[str] = []

    def __call__(self, request: httpx2.Request) -> httpx2.Response:
        path = request.url.path
        if path.endswith("/events/stream"):
            self.calls.append("stream")
            body = "".join(
                f"event: {event['type']}\ndata: {json.dumps(event)}\n\n"
                for event in self.events
            )
            return httpx2.Response(
                200, text=body, headers={"content-type": "text/event-stream"}
            )
        if path.endswith("/events"):
            self.calls.append("send")
            event = json.loads(request.content)["events"][0]
            self.sent.append((path.split("/")[3], event["content"]))
            self.answered.append(event.get("custom_tool_use_id"))
            return httpx2.Response(200, json={"data": []})
        if request.method == "POST":
            self.created.append(json.loads(request.content))
            return httpx2.Response(200, json={**self.session, "id": "sesn_new"})
        return httpx2.Response(200, json=self.session)


def _agent(api: _ScriptedApi) -> PaperChatAgent:
    client = Anthropic(
        api_key="test",
        http_client=httpx2.Client(transport=httpx2.MockTransport(api)),
    )
    library = create_autospec(PaperLibrary, instance=True)
    library.catalogue.return_value = [{"arxiv_id": "2501.00001", "title": "Paper One"}]
    library.read.return_value = PAPERS[0]
    return PaperChatAgent(client, library, agent_id="agent_1", environment_id="env_1")


def test_first_question_sends_the_papers_and_streams_the_whole_answer():
    api = _ScriptedApi(ANSWER)

    items = list(_agent(api).stream_answer(PAPERS, FIRST))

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
        _tool_call(number, "read_paper", arxiv_id="2501.00001")
        for number in range(1, MAX_READS_PER_QUESTION + 2)
    ]
    api = _ScriptedApi(
        [_tool_call(0, "list_library"), *reads, _idle("requires_action"), *ANSWER]
    )

    items = list(_agent(api).stream_answer([], FIRST))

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


@pytest.mark.parametrize(
    ("papers", "metadata"),
    [(PAPERS, {"papers": "2501.00001"}), ([], {})],
    ids=["selected-papers", "whole-library"],
)
def test_follow_up_sends_only_the_question_to_the_same_session(papers, metadata):
    api = _ScriptedApi(ANSWER, {"metadata": metadata})

    items = list(_agent(api).stream_answer(papers, FOLLOW_UP, "sesn_old"))

    assert "".join(str(item) for item in items).strip() == "Hello there"
    assert api.created == []
    assert api.sent == [("sesn_old", [{"type": "text", "text": "Why?"}])]


@pytest.mark.parametrize(
    "session",
    [
        {"agent": {"id": "agent_of_something_else"}},
        {"metadata": {"papers": "2501.00002"}},
    ],
    ids=["other-agent", "other-papers"],
)
def test_a_session_that_does_not_fit_is_replaced_with_the_history(session):
    api = _ScriptedApi(ANSWER, session)

    items = list(_agent(api).stream_answer(PAPERS, FOLLOW_UP, "sesn_old"))

    assert items[0] == SessionStarted("sesn_new")
    session_id, content = api.sent[0]
    assert session_id == "sesn_new"
    assert content[0]["type"] == "document"
    assert "assistant: Testing." in content[1]["text"]
    assert content[1]["text"].endswith("Why?")


@pytest.mark.parametrize(
    "events",
    [[_delta("Hel")], [_idle("retries_exhausted")]],
    ids=["dropped-stream", "retries-exhausted"],
)
def test_an_unfinished_answer_is_an_error(events):
    with pytest.raises(ChatSessionError):
        list(_agent(_ScriptedApi(events)).stream_answer(PAPERS, FIRST))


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

    api = _ScriptedApi(
        [error("retrying"), error("exhausted"), _idle("retries_exhausted")]
    )
    items = _agent(api).stream_answer(PAPERS, FIRST)

    assert next(items) == SessionStarted("sesn_new")
    assert next(items) == Retrying()
    with pytest.raises(ChatSessionError) as raised:
        next(items)
    assert raised.value.error_type == "billing_error"
