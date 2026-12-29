"""Writes paper summaries with the paper summary agent (`agents/paper-summary.md`)."""

import json
import logging
from pathlib import Path
from typing import Any, Self

from anthropic import Anthropic
from anthropic.types.beta.session_create_params import Agent

from ..models.paper import Paper
from .agent_session import (
    ENVIRONMENT_FILE,
    AgentSessionError,
    ContentBlock,
    answer_tool,
    paper_block,
    read_resource_ids,
    run_turn,
    text_block,
)
from .paper_library import ChatPaper, PaperLibrary

logger = logging.getLogger(__name__)

AGENT_FILE = "./agents/paper-summary.md"
MAX_READS = 2  # Each paper read costs its full text in tokens
# Safety classifiers also decline some harmless papers, for example on security or
# AI research. This model has none, and Managed Agents does not fall back by itself.
FALLBACK_MODEL = "claude-opus-4-8"


class SummaryService:
    def __init__(
        self,
        client: Anthropic,
        library: PaperLibrary,
        agent_id: str,
        environment_id: str,
    ) -> None:
        self.client = client
        self.library = library
        self.agent_id = agent_id
        self.environment_id = environment_id

    @classmethod
    def from_lock_file(
        cls, client: Anthropic, library: PaperLibrary, lock_file: Path
    ) -> Self:
        ids = read_resource_ids(lock_file)
        return cls(client, library, ids[AGENT_FILE], ids[ENVIRONMENT_FILE])

    def summarize(self, paper: Paper, content: str) -> str:
        """Return an HTML summary, which may compare the paper with the library's.

        Raises if the agent did not finish it.
        """
        message = [
            paper_block(ChatPaper(paper.arxiv_id, paper.title, content)),
            text_block(_request(paper, self._other_papers(paper))),
        ]
        try:
            return self._run(self.agent_id, message)
        except AgentSessionError as e:
            if e.reason != "refusal":
                raise
            logger.warning(f"{e}: retrying {paper.arxiv_id} with {FALLBACK_MODEL}")
            fallback: Agent = {
                "type": "agent_with_overrides",
                "id": self.agent_id,
                "model": {"id": FALLBACK_MODEL, "effort": "medium"},
            }
            return self._run(fallback, message)

    def _run(self, agent: Agent, message: list[ContentBlock]) -> str:
        session_id = self.client.beta.sessions.create(
            agent=agent, environment_id=self.environment_id
        ).id
        summary = ""
        reads = 0
        for event in run_turn(self.client, session_id, message):
            if event.type == "agent.message":
                summary += "".join(b.text for b in event.content if b.type == "text")
            elif event.type == "agent.custom_tool_use":
                # Text before a tool call is a remark, not part of the summary.
                summary = ""
                reads += 1
                result = self._read(str(event.input.get("arxiv_id")), reads)
                answer_tool(self.client, session_id, event.id, result)
        if not summary.strip():
            raise RuntimeError("Claude returned no summary")
        return summary

    def _other_papers(self, paper: Paper) -> list[dict[str, Any]]:
        try:
            catalogue = self.library.catalogue()
        except Exception as e:
            logger.warning(f"Summarizing without the library: {e}")
            return []
        return [entry for entry in catalogue if entry["arxiv_id"] != paper.arxiv_id]

    def _read(self, arxiv_id: str, reads: int) -> ContentBlock:
        if reads > MAX_READS:
            return text_block(f"Only {MAX_READS} papers can be read per summary.")
        try:
            paper = self.library.read(arxiv_id)
        except Exception as e:
            logger.warning(f"Could not read {arxiv_id} for a comparison: {e}")
            paper = None
        if paper is None:
            return text_block("This paper cannot be read. Do not compare with it.")
        return paper_block(paper)


def _request(paper: Paper, other_papers: list[dict[str, Any]]) -> str:
    return (
        "Summarize the attached paper.\n\n"
        f"Title: {paper.title}\n"
        f"Authors: {', '.join(author.name for author in paper.authors)}\n"
        f"Published: {paper.published.strftime('%B %Y')}\n\n"
        "Other papers in the library:\n"
        f"{json.dumps(other_papers, ensure_ascii=False)}"
    )
