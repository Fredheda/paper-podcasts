from datetime import datetime
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from backend.app.config import SUMMARY_PROMPT_FILE
from src.models.paper import Author, Paper
from src.services.summary_service import SummaryService


def test_an_incomplete_summary_is_an_error() -> None:
    client = MagicMock()
    stream = client.beta.messages.stream.return_value.__enter__.return_value
    stream.get_final_message.return_value = SimpleNamespace(
        stop_reason="max_tokens",
        content=[SimpleNamespace(type="text", text="<p>Half")],
    )
    paper = Paper(
        "2501.00001", "Title", [Author("Ada Lovelace")], "", datetime(2025, 1, 1)
    )

    with pytest.raises(RuntimeError, match="max_tokens"):
        SummaryService(client, SUMMARY_PROMPT_FILE).summarize(paper, "Body {x}")

    # The real prompt file still fits the code that fills it.
    prompt = client.beta.messages.stream.call_args.kwargs["messages"][0]["content"]
    assert "Body {x}" in prompt
