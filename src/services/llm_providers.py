"""LLM provider implementations for paper summarization."""

import logging
from abc import ABC, abstractmethod

from anthropic import Anthropic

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
