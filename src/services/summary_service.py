"""Writes paper summaries with Claude."""

from pathlib import Path

from anthropic import Anthropic

from ..models.paper import Paper

MODEL = "claude-opus-5-6"
MAX_TOKENS = 16000  # Thinking included


class SummaryService:
    def __init__(self, client: Anthropic, prompt_file: Path) -> None:
        self.client = client
        self.prompt = prompt_file.read_text(encoding="utf-8")

    def summarize(self, paper: Paper, content: str) -> str:
        """Return an HTML summary; raises if the model did not finish it."""
        prompt = self.prompt.format(
            paper_content=content,
            title=paper.title,
            authors=", ".join(author.name for author in paper.authors),
            published=paper.published.strftime("%B %Y"),
        )

        # Streaming avoids HTTP timeouts on long papers. `fallbacks` lets the API
        # retry on another Claude model when a safety classifier declines a paper.
        with self.client.beta.messages.stream(
            model=MODEL,
            max_tokens=MAX_TOKENS,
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
        return text
