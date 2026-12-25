"""Paper chat on Claude Managed Agents.

The agent and its environment are defined in `agents/` and `environments/` and
created with `ant apply`, which records their IDs in `claude-lock.json`. This
module only starts and continues sessions of that agent.
"""

import json
import logging
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Optional, Self, TypedDict

from anthropic import Anthropic, BadRequestError, NotFoundError
from anthropic.types.beta.sessions.beta_managed_agents_document_block_param import (
    BetaManagedAgentsDocumentBlockParam,
)
from anthropic.types.beta.sessions.beta_managed_agents_text_block_param import (
    BetaManagedAgentsTextBlockParam,
)

logger = logging.getLogger(__name__)

AGENT_FILE = "./agents/paper-chat.md"
ENVIRONMENT_FILE = "./environments/paper-chat.yaml"
PAPERS_KEY = "papers"


class ChatTurn(TypedDict):
    role: str
    content: str


@dataclass(frozen=True)
class ChatPaper:
    arxiv_id: str
    title: str
    text: str


@dataclass(frozen=True)
class SessionStarted:
    """A new session replaced the caller's; pass its ID with the next question."""

    session_id: str


class PaperChatAgent:
    """Streams answers from the paper chat agent, one session per conversation."""

    def __init__(self, client: Anthropic, agent_id: str, environment_id: str) -> None:
        self.client = client
        self.agent_id = agent_id
        self.environment_id = environment_id

    @classmethod
    def from_lock_file(cls, client: Anthropic, lock_file: Path) -> Optional[Self]:
        """Build from `claude-lock.json`; None when the agent was never applied."""
        if not lock_file.exists():
            return None
        resources = json.loads(lock_file.read_text(encoding="utf-8"))["resources"]
        if AGENT_FILE not in resources or ENVIRONMENT_FILE not in resources:
            return None
        return cls(
            client=client,
            agent_id=resources[AGENT_FILE]["id"],
            environment_id=resources[ENVIRONMENT_FILE]["id"],
        )

    def stream_answer(
        self,
        papers: Sequence[ChatPaper],
        messages: Sequence[ChatTurn],
        session_id: Optional[str] = None,
    ) -> Iterator[SessionStarted | str]:
        """Yield the answer to the last message as text chunks.

        `session_id` is continued when it still fits the conversation. Otherwise
        a new session gets the papers and the earlier messages, and is announced
        first.
        """
        question = messages[-1]["content"]
        papers_key = ",".join(sorted(paper.arxiv_id for paper in papers))

        if session_id and self._can_continue(session_id, papers_key):
            content: list[
                BetaManagedAgentsDocumentBlockParam | BetaManagedAgentsTextBlockParam
            ] = [{"type": "text", "text": question}]
        else:
            session_id = self.client.beta.sessions.create(
                agent=self.agent_id,
                environment_id=self.environment_id,
                metadata={PAPERS_KEY: papers_key},
            ).id
            logger.info("Started chat session %s", session_id)
            yield SessionStarted(session_id)
            content = [
                *(_document(paper) for paper in papers),
                {"type": "text", "text": _with_history(messages[:-1], question)},
            ]

        yield from self._stream_turn(session_id, content)

    def _can_continue(self, session_id: str, papers_key: str) -> bool:
        """The ID comes from the browser, so check that it is this agent's session.

        A session that is still answering an abandoned question is not reused:
        its stream would mix the old answer into the new one.
        """
        try:
            session = self.client.beta.sessions.retrieve(session_id)
        except (NotFoundError, BadRequestError):
            return False
        return (
            session.agent.id == self.agent_id
            and session.status == "idle"
            and session.archived_at is None
            and session.metadata.get(PAPERS_KEY) == papers_key
        )

    def _stream_turn(
        self,
        session_id: str,
        content: list[
            BetaManagedAgentsDocumentBlockParam | BetaManagedAgentsTextBlockParam
        ],
    ) -> Iterator[str]:
        previews: dict[str, str] = {}
        last_error = "no error reported"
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
                    yield text[len(previews.pop(event.id, "")) :]
                elif event.type == "session.error":
                    last_error = f"{event.error.type}: {event.error.message}"
                elif event.type == "session.status_idle":
                    if event.stop_reason.type == "end_turn":
                        return
                    raise RuntimeError(
                        f"Chat session stopped: {event.stop_reason.type} ({last_error})"
                    )
                elif event.type == "session.status_terminated":
                    raise RuntimeError(f"Chat session terminated ({last_error})")
        raise RuntimeError("Chat session stream ended before the answer was complete")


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
