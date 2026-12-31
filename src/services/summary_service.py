"""Writes paper summaries with the paper summary agent (`agents/paper-summary.md`)."""

import json
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Self

from anthropic import Anthropic
from anthropic.types.beta.session_create_params import Agent

from ..models.board import Board
from ..models.narration import Language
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
from .whiteboard import BOARD_END, BOARD_START, parse_board

logger = logging.getLogger(__name__)

AGENT_FILE = "./agents/paper-summary.md"
MAX_READS = 2  # Each paper read costs its full text in tokens
# Safety classifiers also decline some harmless papers. This model answers more
# AI research, math and biology than the agent's own, but can decline security
# papers too. Managed Agents does not fall back by itself.
FALLBACK_MODEL = "claude-opus-5-5"


@dataclass(frozen=True)
class Summary:
    html: str
    board: Board | None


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

    def summarize(
        self, owner: str, paper: Paper, content: str, language: Language
    ) -> Summary:
        """Return an HTML summary and its whiteboard.

        The summary may compare the paper with others in the owner's library.

        Raises if the agent did not finish it.
        """
        message = [
            paper_block(ChatPaper(paper.arxiv_id, paper.title, content)),
            text_block(_request(paper, self.library.catalogue(owner), language)),
        ]
        try:
            return self._run(owner, self.agent_id, message)
        except AgentSessionError as e:
            if e.reason != "refusal":
                raise
            logger.warning(f"{e}: retrying {paper.arxiv_id} with {FALLBACK_MODEL}")
            fallback: Agent = {
                "type": "agent_with_overrides",
                "id": self.agent_id,
                "model": {"id": FALLBACK_MODEL, "effort": "high"},
            }
            return self._run(owner, fallback, message)

    def _run(self, owner: str, agent: Agent, message: list[ContentBlock]) -> Summary:
        session_id = self.client.beta.sessions.create(
            agent=agent, environment_id=self.environment_id
        ).id
        answer = ""
        reads = 0
        for event in run_turn(self.client, session_id, message):
            if event.type == "agent.message":
                answer += "".join(b.text for b in event.content if b.type == "text")
            elif event.type == "agent.custom_tool_use":
                # Text before a tool call is a remark, not part of the answer.
                answer = ""
                reads += 1
                result = self._read(owner, str(event.input.get("arxiv_id")), reads)
                answer_tool(self.client, session_id, event.id, result)
        html, _, rest = answer.partition(BOARD_START)
        if not html.strip():
            raise RuntimeError("Claude returned no summary")
        return Summary(html, parse_board(rest.partition(BOARD_END)[0]))

    def _read(self, owner: str, arxiv_id: str, reads: int) -> ContentBlock:
        if reads > MAX_READS:
            return text_block(f"Only {MAX_READS} papers can be read per summary.")
        try:
            paper = self.library.read(owner, arxiv_id)
        except Exception as e:
            logger.warning(f"Could not read {arxiv_id} for a comparison: {e}")
            paper = None
        if paper is None:
            return text_block("This paper cannot be read. Do not compare with it.")
        return paper_block(paper)


def _request(
    paper: Paper, other_papers: list[dict[str, Any]], language: Language
) -> str:
    return (
        f"Summarize the attached paper in {language.name.capitalize()}. Write the "
        "whiteboard's section titles, cues, labels and texts in that language too, "
        "but keep its keys, shapes, colours and picture names as they are.\n\n"
        f"Title: {paper.title}\n"
        f"{_origin(paper)}\n\n"
        "Other papers in the library:\n"
        f"{json.dumps(other_papers, ensure_ascii=False)}"
    )


def _origin(paper: Paper) -> str:
    if paper.is_upload:
        return (
            "The listener uploaded this document. Take its authors and its date only "
            "from its text, and leave out what the text does not say."
        )
    return (
        f"Authors: {', '.join(author.name for author in paper.authors)}\n"
        f"Published: {paper.published.strftime('%B %Y')}"
    )
