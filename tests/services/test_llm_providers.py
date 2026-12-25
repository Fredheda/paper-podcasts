"""Tests for the LLM providers."""

from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest

from src.services.llm_providers import ClaudeProvider, OpenAIProvider


def _mock_stream(chunks: list[str]):
    events = []
    for text in chunks:
        delta = MagicMock()
        delta.content = text
        choice = MagicMock()
        choice.delta = delta
        chunk = MagicMock()
        chunk.choices = [choice]
        events.append(chunk)
    return iter(events)


def _claude_reply(stop_reason: str, *blocks: SimpleNamespace):
    """A ClaudeProvider whose client returns one scripted final message."""
    provider = ClaudeProvider(api_key="sk-ant-test")
    provider.client = MagicMock()
    stream = provider.client.beta.messages.stream.return_value.__enter__.return_value
    stream.get_final_message.return_value = SimpleNamespace(
        stop_reason=stop_reason, content=list(blocks), model=provider.model
    )
    return provider


def test_claude_generate_returns_only_the_text():
    provider = _claude_reply(
        "end_turn",
        SimpleNamespace(type="thinking", thinking="private"),
        SimpleNamespace(type="text", text="<h2>Summary</h2>"),
        SimpleNamespace(type="text", text="<p>Body</p>"),
    )

    assert provider.generate("Summarize.", 100) == "<h2>Summary</h2><p>Body</p>"


@pytest.mark.parametrize("stop_reason", ["refusal", "max_tokens"])
def test_claude_generate_rejects_an_incomplete_summary(stop_reason: str):
    provider = _claude_reply(stop_reason, SimpleNamespace(type="text", text="<p>Half"))

    with pytest.raises(RuntimeError, match=stop_reason):
        provider.generate("Summarize.", 100)


def test_stream_chat_yields_content_deltas():
    with patch("src.services.llm_providers.OpenAI") as mock_openai_cls:
        mock_client = MagicMock()
        mock_openai_cls.return_value = mock_client
        mock_client.chat.completions.create.return_value = _mock_stream(["Hel", "lo"])

        provider = OpenAIProvider(api_key="sk-test")
        chunks = list(
            provider.stream_chat(
                messages=[{"role": "user", "content": "hi"}],
                system="You are helpful.",
            )
        )

        assert chunks == ["Hel", "lo"]
        _, kwargs = mock_client.chat.completions.create.call_args
        assert kwargs["messages"][0] == {
            "role": "system",
            "content": "You are helpful.",
        }
        assert kwargs["stream"] is True
        assert "temperature" not in kwargs
