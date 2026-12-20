"""Tests for the chat route: the failing stream."""

import logging
from collections.abc import Iterator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.app.routes import chat as chat_module
from backend.app.state import state as app_state

PLANTED = (
    "RateLimitError: key sk-proj-PLANTEDKEY1234 org-PLANTEDORG99 req_PLANTEDREQ99 "
    "at https://planted.invalid/v1/chat?code=PLANTEDQUERY"
)
PLANTED_FRAGMENTS = (
    "PLANTEDKEY",
    "PLANTEDORG",
    "PLANTEDREQ",
    "planted.invalid",
    "PLANTEDQUERY",
)


class _FailingProvider:
    def __init__(self, chunks_before_error: int) -> None:
        self.chunks_before_error = chunks_before_error

    def stream_chat(self, **_: object) -> Iterator[str]:
        for i in range(self.chunks_before_error):
            yield f"chunk{i} "
        raise RuntimeError(PLANTED)


@pytest.fixture
def stream_client(monkeypatch):
    monkeypatch.setattr(chat_module, "_build_system_prompt", lambda _ids: "system")
    app = FastAPI()
    app.include_router(chat_module.router)
    return TestClient(app)


def _post(client: TestClient):
    return client.post(
        "/api/chat/stream",
        json={
            "arxiv_ids": ["2301.12345"],
            "messages": [{"role": "user", "content": "hi"}],
        },
    )


def test_stream_failure_logs_the_redacted_error_without_a_traceback(
    stream_client, monkeypatch, caplog
):
    monkeypatch.setattr(app_state, "llm_provider", _FailingProvider(1))
    caplog.set_level(logging.INFO)

    _post(stream_client)

    text = caplog.text
    assert "Chat stream failed: RuntimeError: " in text
    assert "[redacted-key]" in text
    assert "[redacted-url]" in text
    for fragment in PLANTED_FRAGMENTS:
        assert fragment not in text
    assert all(record.exc_info is None for record in caplog.records)
