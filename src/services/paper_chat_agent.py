"""Paper chat on Claude Managed Agents.

Starts and continues sessions of the paper chat agent (`agents/paper-chat.md`),
and answers its tools. All of them only read: a suggested paper is processed only
when the user presses its button.
"""

import json
import logging
from collections import Counter
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Optional, Self, TypedDict

import arxiv
import requests
from anthropic import Anthropic
from anthropic.types.beta.sessions.beta_managed_agents_agent_custom_tool_use_event import (
    BetaManagedAgentsAgentCustomToolUseEvent,
)
from pydantic import BaseModel, Field, ValidationError

from ..models.paper import Paper
from .agent_session import (
    ENVIRONMENT_FILE,
    ContentBlock,
    answer_tool,
    paper_block,
    read_resource_ids,
    run_turn,
    text_block,
)
from .arxiv_service import ArxivService
from .paper_library import ChatPaper, PaperLibrary
from .whiteboard import AnswerPart, AnswerReader

logger = logging.getLogger(__name__)

AGENT_FILE = "./agents/paper-chat.md"
OWNER_KEY = "owner"
PAPERS_KEY = "papers"
MAX_READS_PER_QUESTION = 5  # Each paper read costs its full text in tokens
MAX_SEARCHES_PER_QUESTION = 4  # Each result costs its abstract in tokens
RESULTS_PER_SEARCH = 25
_ARXIV_ERRORS = (ValidationError, arxiv.ArxivError, requests.RequestException)


class ChatTurn(TypedDict):
    role: str
    content: str


@dataclass(frozen=True)
class SessionStarted:
    """A new session replaced the caller's; pass its ID with the next question."""

    session_id: str


@dataclass(frozen=True)
class Retrying:
    """Claude hit a passing error and is trying again by itself."""


@dataclass(frozen=True)
class SearchingLibrary:
    """The agent is looking for papers that fit the question."""


@dataclass(frozen=True)
class ReadingPaper:
    """The agent is reading a paper it picked from the library."""

    title: str


@dataclass(frozen=True)
class SearchingArxiv:
    """The agent is looking for papers that are not in the library."""


@dataclass(frozen=True)
class SuggestedPaper:
    """A paper as arXiv describes it, and why the agent suggests it."""

    paper: Paper
    reason: str


@dataclass(frozen=True)
class SuggestedPapers:
    papers: list[SuggestedPaper]


type ToolUpdate = SearchingLibrary | ReadingPaper | SearchingArxiv | SuggestedPapers
type ChatUpdate = SessionStarted | Retrying | ToolUpdate | AnswerPart


class _ArxivSearch(BaseModel):
    query: str
    days: int | None = Field(default=None, ge=1, le=3650)


class _Suggestion(BaseModel):
    arxiv_id: str
    reason: str


class _Suggestions(BaseModel):
    papers: list[_Suggestion]


class PaperChatAgent:
    """Streams answers from the paper chat agent, one session per conversation."""

    def __init__(
        self,
        client: Anthropic,
        library: PaperLibrary,
        arxiv_service: ArxivService,
        agent_id: str,
        environment_id: str,
    ) -> None:
        self.client = client
        self.library = library
        self.arxiv = arxiv_service
        self.agent_id = agent_id
        self.environment_id = environment_id

    @classmethod
    def from_lock_file(
        cls,
        client: Anthropic,
        library: PaperLibrary,
        arxiv_service: ArxivService,
        lock_file: Path,
    ) -> Self:
        ids = read_resource_ids(lock_file)
        return cls(
            client=client,
            library=library,
            arxiv_service=arxiv_service,
            agent_id=ids[AGENT_FILE],
            environment_id=ids[ENVIRONMENT_FILE],
        )

    def stream_answer(
        self,
        owner: str,
        papers: Sequence[ChatPaper],
        messages: Sequence[ChatTurn],
        session_id: Optional[str] = None,
    ) -> Iterator[ChatUpdate]:
        """Yield the answer to the last message, as text chunks and drawings.

        `papers` are the ones the user selected. With none, the agent finds the
        papers that fit the conversation in the owner's library.

        `session_id` is continued when it still fits the conversation. Otherwise
        a new session gets the papers and the earlier messages, and is announced
        first.
        """
        question = messages[-1]["content"]
        metadata = {OWNER_KEY: owner}
        if papers:
            metadata[PAPERS_KEY] = ",".join(sorted(paper.arxiv_id for paper in papers))

        if session_id and self._can_continue(session_id, metadata):
            content: list[ContentBlock] = [text_block(question)]
        else:
            session_id = self.client.beta.sessions.create(
                agent=self.agent_id,
                environment_id=self.environment_id,
                metadata=metadata,
            ).id
            yield SessionStarted(session_id)
            content = [
                *(paper_block(paper) for paper in papers),
                text_block(_with_history(messages[:-1], question)),
            ]

        yield from self._stream_turn(owner, session_id, content)

    def _can_continue(self, session_id: str, metadata: dict[str, str]) -> bool:
        """The ID comes from the browser, so check that the session fits."""
        session = self.client.beta.sessions.retrieve(session_id)
        return session.agent.id == self.agent_id and session.metadata == metadata

    def _stream_turn(
        self,
        owner: str,
        session_id: str,
        content: list[ContentBlock],
    ) -> Iterator[ChatUpdate]:
        previews: dict[str, str] = {}
        answer = AnswerReader()
        uses: Counter[str] = Counter()
        for event in run_turn(
            self.client, session_id, content, event_deltas=["agent.message"]
        ):
            if event.type == "event_delta":
                chunk = event.delta.content.text
                previews[event.event_id] = previews.get(event.event_id, "") + chunk
                yield from answer.read(chunk)
            elif event.type == "agent.message":
                # Deltas can stop early; the message always has the full text.
                text = "".join(b.text for b in event.content if b.type == "text")
                # Another message can follow a tool call, hence the paragraph end.
                yield from answer.read(text[len(previews.pop(event.id, "")) :] + "\n\n")
                answer = AnswerReader()
            elif event.type == "agent.custom_tool_use":
                uses[event.name] += 1
                yield from self._answer_tool(owner, session_id, event, uses[event.name])
            elif (
                event.type == "session.error"
                and event.error.retry_status.type == "retrying"
            ):
                yield Retrying()

    def _answer_tool(
        self,
        owner: str,
        session_id: str,
        call: BetaManagedAgentsAgentCustomToolUseEvent,
        use: int,
    ) -> Iterator[ToolUpdate]:
        if call.name == "list_library":
            yield SearchingLibrary()
            result = text_block(
                json.dumps(self.library.catalogue(owner), ensure_ascii=False)
            )
        elif call.name == "search_arxiv":
            yield SearchingArxiv()
            result = text_block(self._search_arxiv(owner, call.input, use))
        elif call.name == "suggest_papers":
            outcome = self._suggest(call.input)
            if isinstance(outcome, SuggestedPapers):
                yield outcome
                titles = [suggested.paper.title for suggested in outcome.papers]
                outcome = f"The user now sees: {json.dumps(titles, ensure_ascii=False)}"
            result = text_block(outcome)
        elif use > MAX_READS_PER_QUESTION:
            result = text_block(
                f"Only {MAX_READS_PER_QUESTION} papers can be read per question. "
                "Answer from the ones you have, and say which you did not read."
            )
        elif paper := self.library.read(owner, str(call.input.get("arxiv_id"))):
            yield ReadingPaper(paper.title)
            result = paper_block(paper)
        else:
            result = text_block("The library has no paper with this arxiv_id.")
        answer_tool(self.client, session_id, call.id, result)

    def _search_arxiv(self, owner: str, tool_input: object, use: int) -> str:
        if use > MAX_SEARCHES_PER_QUESTION:
            return (
                f"Only {MAX_SEARCHES_PER_QUESTION} searches are possible per question. "
                "Choose from what you have found."
            )
        try:
            search = _ArxivSearch.model_validate(tool_input)
            papers = self.arxiv.search(search.query, search.days, RESULTS_PER_SEARCH)
        except _ARXIV_ERRORS as error:
            return _arxiv_failure(error)
        library = {entry["arxiv_id"] for entry in self.library.catalogue(owner)}
        return json.dumps(
            [
                {
                    "arxiv_id": paper.arxiv_id,
                    "title": paper.title,
                    "abstract": paper.abstract,
                    "published": f"{paper.published:%Y-%m-%d}",
                    "in_library": paper.arxiv_id in library,
                }
                for paper in papers
            ],
            ensure_ascii=False,
        )

    def _suggest(self, tool_input: object) -> SuggestedPapers | str:
        """Look the papers up again, so that nothing shown but the reason is the agent's."""
        try:
            suggestions = _Suggestions.model_validate(tool_input).papers
            found = self.arxiv.get_papers([s.arxiv_id for s in suggestions])
        except _ARXIV_ERRORS as error:
            return _arxiv_failure(error)
        papers = {paper.arxiv_id: paper for paper in found}
        shown = [
            SuggestedPaper(papers[s.arxiv_id], s.reason)
            for s in suggestions
            if s.arxiv_id in papers
        ]
        return SuggestedPapers(shown) if shown else "arXiv has none of these papers."


def _arxiv_failure(error: Exception) -> str:
    logger.warning("arXiv tool call failed: %s", type(error).__name__)
    return (
        "This did not work. Check the input and the query syntax and try once more. "
        "If it fails again, tell the user that arXiv could not be searched."
    )


def _with_history(earlier: Sequence[ChatTurn], question: str) -> str:
    if not earlier:
        return question
    transcript = "\n\n".join(f"{turn['role']}: {turn['content']}" for turn in earlier)
    return (
        "Our conversation so far, possibly about other papers:\n\n"
        f"<conversation>\n{transcript}\n</conversation>\n\n{question}"
    )
