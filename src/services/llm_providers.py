"""LLM provider implementations for paper summarization."""

import logging
import os
from abc import ABC, abstractmethod
from typing import Any, Iterator, List, Optional, TypedDict

from anthropic import Anthropic
from openai import OpenAI


class ChatTurn(TypedDict):
    role: str
    content: str


logger = logging.getLogger(__name__)


class LLMProvider(ABC):
    """Abstract base class for providers that write paper summaries."""

    @abstractmethod
    def generate(self, prompt: str, max_tokens: int) -> str:
        """
        Generate text from the LLM.

        Args:
            prompt: The input prompt
            max_tokens: Maximum tokens to generate, thinking included

        Returns:
            The complete generated text

        Raises:
            RuntimeError: If the model did not return a complete text
        """


class ClaudeProvider(LLMProvider):
    """Claude provider for one-shot generation (paper summaries)."""

    def __init__(self, api_key: str, model: str = "claude-opus-5-6"):
        self.model = model
        self.client = Anthropic(api_key=api_key)
        logger.info(f"Initialized Claude provider with model: {self.model}")

    def generate(self, prompt: str, max_tokens: int) -> str:
        logger.info(f"Generating response with {self.model}")

        # Streaming avoids HTTP timeouts on long papers. `fallbacks` lets the API
        # retry on another Claude model when a safety classifier declines a paper.
        with self.client.beta.messages.stream(
            model=self.model,
            max_tokens=max_tokens,
            output_config={"effort": "medium"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            messages=[{"role": "user", "content": prompt}],
        ) as stream:
            message = stream.get_final_message()

        text = "".join(block.text for block in message.content if block.type == "text")
        if message.stop_reason != "end_turn" or not text.strip():
            raise RuntimeError(
                f"Claude returned no complete text (stop_reason={message.stop_reason})"
            )

        logger.info(f"Generated {len(text)} characters with {message.model}")
        return text


class OpenAIProvider:
    """OpenAI chat completions provider (paper chat)."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: str = "gpt-5.6-luna",
    ):
        """
        Initialize the OpenAI provider.

        Args:
            api_key: OpenAI API key (if None, reads from OPENAI_API_KEY env var)
            model: Model to use (default: gpt-5.6-luna, OpenAI's
                cost-optimized tier)
        """
        self.api_key = api_key or os.getenv("OPENAI_API_KEY")
        if not self.api_key:
            raise ValueError(
                "OpenAI API key must be provided or set in OPENAI_API_KEY environment variable"
            )

        self.model = model
        self.client = OpenAI(api_key=self.api_key)
        logger.info(f"Initialized OpenAI provider with model: {self.model}")

    def stream_chat(
        self,
        messages: List[ChatTurn],
        system: Optional[str] = None,
        max_tokens: int = 2048,
        temperature: float = 0.7,
    ) -> Iterator[str]:
        logger.info(f"Streaming chat with {self.model} ({len(messages)} messages)")

        chat_messages: List[Any] = []
        if system:
            chat_messages.append({"role": "system", "content": system})
        chat_messages.extend(messages)

        stream = self.client.chat.completions.create(
            model=self.model,
            max_completion_tokens=max_tokens,
            # `temperature` is not forwarded: this model family rejects any
            # value other than the default (1) with a 400.
            messages=chat_messages,
            stream=True,
        )

        for chunk in stream:
            if chunk.choices and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content
