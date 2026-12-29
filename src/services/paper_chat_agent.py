"""Paper chat on Claude Managed Agents.

The agent and its environment are defined in `agents/` and `environments/` and
created with `ant apply`, which records their IDs in `claude-lock.json`. This
module starts and continues sessions of that agent, and answers its two tools:
`list_library` and `read_paper`. Both only read.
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
from anthropic.types.beta.sessions.beta_managed_agents_document_block_param import (
    BetaManagedAgentsDocumentBlockParam,
)
from anthropic.types.beta.sessions.beta_managed_agents_text_block_param import (
    BetaManagedAgentsTextBlockParam,
)

from .paper_library import ChatPaper, PaperLibrary

AGENT_FILE = "./agents/paper-chat.md"
ENVIRONMENT_FILE = "./environments/paper-chat.yaml"
PAPERS_KEY = "papers"
MAX_READS_PER_QUESTION = 5  # Each paper read costs its full text in tokens

type ContentBlock = (
    BetaManagedAgentsDocumentBlockParam | BetaManagedAgentsTextBlockParam
)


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


type ChatUpdate = SessionStarted | Retrying | SearchingLibrary | ReadingPaper | str


class ChatSessionError(RuntimeError):
    """A session stopped without an answer; `error_type` is the API's name for why."""

    def __init__(self, reason: str, error_type: str, detail: str) -> None:
        super().__init__(f"Chat session {reason} ({error_type}: {detail})")
        self.error_type = error_type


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
    ) -> Optional[Self]:
        """Build from `claude-lock.json`; None when the agent was never applied."""
        if not lock_file.exists():
            return None
        resources = json.loads(lock_file.read_text(encoding="utf-8"))["resources"]
        return cls(
            client=client,
            library=library,
            agent_id=resources[AGENT_FILE]["id"],
            environment_id=resources[ENVIRONMENT_FILE]["id"],
        )

    def stream_answer(
        self,
        papers: Sequence[ChatPaper],
        messages: Sequence[ChatTurn],
        session_id: Optional[str] = None,
    ) -> Iterator[ChatUpdate]:
        """Yield the answer to the last message as text chunks.

        `papers` are the ones the user selected. With none, the agent finds the
        papers that fit the conversation in the library.

        `session_id` is continued when it still fits the conversation. Otherwise
        a new session gets the papers and the earlier messages, and is announced
        first.
        """
        question = messages[-1]["content"]
        papers_key = ",".join(sorted(paper.arxiv_id for paper in papers))

        if session_id and self._can_continue(session_id, papers_key):
            content: list[ContentBlock] = [{"type": "text", "text": question}]
        else:
            session_id = self.client.beta.sessions.create(
                agent=self.agent_id,
                environment_id=self.environment_id,
                metadata={PAPERS_KEY: papers_key} if papers else {},
            ).id
            yield SessionStarted(session_id)
            content = [
                *(_document(paper) for paper in papers),
                {"type": "text", "text": _with_history(messages[:-1], question)},
            ]

        yield from self._stream_turn(session_id, content)

    def _can_continue(self, session_id: str, papers_key: str) -> bool:
        """The ID comes from the browser, so check that it is this agent's session."""
        session = self.client.beta.sessions.retrieve(session_id)
        return (
            session.agent.id == self.agent_id
            and session.metadata.get(PAPERS_KEY, "") == papers_key
        )

    def _stream_turn(
        self,
        session_id: str,
        content: list[ContentBlock],
    ) -> Iterator[ChatUpdate]:
        previews: dict[str, str] = {}
        reads = 0
        last_error = ("unknown", "no error reported")
        events = self.client.beta.sessions.events
        # The stream has no replay, so it is opened before the message is sent.
        with events.stream(session_id, event_deltas=["agent.message"]) as stream:
            events.send(
                session_id, events=[{"type": "user.message", "content": content}]
            )
            for event in stream:
                if event.type == "event_delta":
                    chunk = event.delta.content.text
                    previews[event.event_id] = previews.get(event.event_id, "") + chunk
                    yield chunk
                elif event.type == "agent.message":
                    # Deltas can stop early; the message always has the full text.
                    text = "".join(b.text for b in event.content if b.type == "text")
                    # Another message can follow a tool call, hence the paragraph end.
                    yield text[len(previews.pop(event.id, "")) :] + "\n\n"
                elif event.type == "agent.custom_tool_use":
                    if event.evaluated_permission != "allow":
                        continue
                    if event.name == "read_paper":
                        reads += 1
                    yield from self._answer_tool(session_id, event, reads)
                elif event.type == "session.error":
                    last_error = (event.error.type, event.error.message)
                    if event.error.retry_status.type == "retrying":
                        yield Retrying()
                elif event.type == "session.status_idle":
                    if event.stop_reason.type == "end_turn":
                        return
                    if event.stop_reason.type != "requires_action":
                        raise ChatSessionError(event.stop_reason.type, *last_error)
                elif event.type == "session.status_terminated":
                    raise ChatSessionError("terminated", *last_error)
        raise ChatSessionError("stream ended early", *last_error)

    def _answer_tool(
        self,
        session_id: str,
        call: BetaManagedAgentsAgentCustomToolUseEvent,
        reads: int,
    ) -> Iterator[SearchingLibrary | ReadingPaper]:
        if call.name == "list_library":
            yield SearchingLibrary()
            result = _text(json.dumps(self.library.catalogue(), ensure_ascii=False))
        elif reads > MAX_READS_PER_QUESTION:
            result = _text(
                f"Only {MAX_READS_PER_QUESTION} papers can be read per question. "
                "Answer from the ones you have, and say which you did not read."
            )
        elif paper := self.library.read(str(call.input.get("arxiv_id"))):
            yield ReadingPaper(paper.title)
            result = _document(paper)
        else:
            result = _text("The library has no paper with this arxiv_id.")
        self.client.beta.sessions.events.send(
            session_id,
            events=[
                {
                    "type": "user.custom_tool_result",
                    "custom_tool_use_id": call.id,
                    "content": [result],
                }
            ],
        )


def _text(text: str) -> BetaManagedAgentsTextBlockParam:
    return {"type": "text", "text": text}


def _document(paper: ChatPaper) -> BetaManagedAgentsDocumentBlockParam:
    return {
        "type": "document",
        "title": f"{paper.title} ({paper.arxiv_id})",
        "source": {"type": "text", "media_type": "text/plain", "data": paper.text},
    }


def _with_history(earlier: Sequence[ChatTurn], question: str) -> str:
    if not earlier:
        return question
    transcript = "\n\n".join(f"{turn['role']}: {turn['content']}" for turn in earlier)
    return (
        "Our conversation so far, possibly about other papers:\n\n"
        f"<conversation>\n{transcript}\n</conversation>\n\n{question}"
    )
