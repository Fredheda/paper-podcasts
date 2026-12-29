import logging
from collections.abc import Iterator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.app.routes import chat as chat_module
from backend.app.state import state
from src.services.paper_chat_agent import ChatPaper


class _FailingAgent:
    def stream_answer(self, *_: object) -> Iterator[str]:
        yield "chunk"
        raise RuntimeError(
            "key sk-ant-PLANTED1234 org-PLANTED99 req_PLANTED99 "
            "Authorization: Bearer PLANTED at https://PLANTED.invalid/v1?code=PLANTED"
        )


def test_stream_failure_logs_the_error_without_secrets(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    monkeypatch.setattr(
        chat_module, "_load_paper", lambda _id: ChatPaper("2301.12345", "Title", "Text")
    )
    monkeypatch.setattr(state, "chat_agent", _FailingAgent(), raising=False)
    caplog.set_level(logging.INFO)
    app = FastAPI()
    app.include_router(chat_module.router)

    TestClient(app).post(
        "/api/chat/stream",
        json={
            "arxiv_ids": ["2301.12345"],
            "messages": [{"role": "user", "content": "hi"}],
        },
    )

    assert "Chat stream failed: RuntimeError: key [redacted-key]" in caplog.text
    assert "PLANTED" not in caplog.text
    # A traceback would repeat the raw message.
    assert all(record.exc_info is None for record in caplog.records)
