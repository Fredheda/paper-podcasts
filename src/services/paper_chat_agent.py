"""Paper chat on Claude Managed Agents.

Starts and continues sessions of the paper chat agent (`agents/paper-chat.md`),
and answers its two tools: `list_library` and `read_paper`. Both only read.
"""

import json
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Optional, Self, TypedDict

from anthropic import Anthropic
from anthropic.types.beta.sessions.beta_managed_agents_agent_custom_tool_use_event import (
    BetaManagedAgentsAgentCustomToolUseEvent,
)

from .agent_session import (
    ENVIRONMENT_FILE,
    ContentBlock,
    answer_tool,
    paper_block,
    read_resource_ids,
    run_turn,
    text_block,
)
from .paper_library import ChatPaper, PaperLibrary
from .whiteboard import AnswerPart, AnswerReader

AGENT_FILE = "./agents/paper-chat.md"
OWNER_KEY = "owner"
PAPERS_KEY = "papers"
MAX_READS_PER_QUESTION = 5  # Each paper read costs its full text in tokens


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


type ChatUpdate = (
    SessionStarted | Retrying | SearchingLibrary | ReadingPaper | AnswerPart
)


class PaperChatAgent:
    """Streams answers from the paper chat agent, one session per conversation."""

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
        return cls(
            client=client,
            library=library,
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
        reads = 0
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
                if event.name == "read_paper":
                    reads += 1
                yield from self._answer_tool(owner, session_id, event, reads)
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
        reads: int,
    ) -> Iterator[SearchingLibrary | ReadingPaper]:
        if call.name == "list_library":
            yield SearchingLibrary()
            result = text_block(
                json.dumps(self.library.catalogue(owner), ensure_ascii=False)
            )
        elif reads > MAX_READS_PER_QUESTION:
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


def _with_history(earlier: Sequence[ChatTurn], question: str) -> str:
    if not earlier:
        return question
    transcript = "\n\n".join(f"{turn['role']}: {turn['content']}" for turn in earlier)
    return (
        "Our conversation so far, possibly about other papers:\n\n"
        f"<conversation>\n{transcript}\n</conversation>\n\n{question}"
    )
