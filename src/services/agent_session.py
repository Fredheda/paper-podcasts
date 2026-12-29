"""Claude Managed Agents sessions, as the paper chat and the summaries use them.

The agents and their environment are defined in `agents/` and `environments/` and
created with `ant apply`, which records their IDs in `claude-lock.json`.
"""

import json
from collections.abc import Iterator, Sequence
from pathlib import Path

from anthropic import Anthropic
from anthropic.types.beta.beta_managed_agents_delta_type import (
    BetaManagedAgentsDeltaType,
)
from anthropic.types.beta.sessions.beta_managed_agents_document_block_param import (
    BetaManagedAgentsDocumentBlockParam,
)
from anthropic.types.beta.sessions.beta_managed_agents_stream_session_events import (
    BetaManagedAgentsStreamSessionEvents,
)
from anthropic.types.beta.sessions.beta_managed_agents_text_block_param import (
    BetaManagedAgentsTextBlockParam,
)

from .paper_library import ChatPaper

ENVIRONMENT_FILE = "./environments/paper-chat.yaml"

type ContentBlock = (
    BetaManagedAgentsDocumentBlockParam | BetaManagedAgentsTextBlockParam
)


class AgentSessionError(RuntimeError):
    """A turn stopped without an answer; `error_type` is the API's name for why."""

    def __init__(self, reason: str, error_type: str, detail: str) -> None:
        super().__init__(f"Agent session {reason} ({error_type}: {detail})")
        self.reason = reason
        self.error_type = error_type


def read_resource_ids(lock_file: Path) -> dict[str, str]:
    """The ID of each applied file, by its path in `claude-lock.json`."""
    resources = json.loads(lock_file.read_text(encoding="utf-8"))["resources"]
    return {path: resource["id"] for path, resource in resources.items()}


def run_turn(
    client: Anthropic,
    session_id: str,
    content: Sequence[ContentBlock],
    event_deltas: Sequence[BetaManagedAgentsDeltaType] = (),
) -> Iterator[BetaManagedAgentsStreamSessionEvents]:
    """Send a message and yield the session's events until its turn is complete.

    The caller answers the `agent.custom_tool_use` events with `answer_tool`.
    """
    last_error = ("unknown", "no error reported")
    events = client.beta.sessions.events
    # The stream has no replay, so it is opened before the message is sent.
    with events.stream(session_id, event_deltas=list(event_deltas)) as stream:
        events.send(session_id, events=[{"type": "user.message", "content": content}])
        for event in stream:
            if event.type == "session.error":
                last_error = (event.error.type, event.error.message)
            elif event.type == "session.status_idle":
                # Either field can be the only sign of a refusal.
                if event.stop_details or event.stop_reason.type == "refusal":
                    category = event.stop_details and event.stop_details.category
                    raise AgentSessionError(
                        "refusal", category or "refusal", "Claude declined the request"
                    )
                if event.stop_reason.type == "end_turn":
                    return
                if event.stop_reason.type != "requires_action":
                    raise AgentSessionError(event.stop_reason.type, *last_error)
            elif event.type == "session.status_terminated":
                raise AgentSessionError("terminated", *last_error)
            yield event
    raise AgentSessionError("stream ended early", *last_error)


def answer_tool(
    client: Anthropic, session_id: str, call_id: str, result: ContentBlock
) -> None:
    client.beta.sessions.events.send(
        session_id,
        events=[
            {
                "type": "user.custom_tool_result",
                "custom_tool_use_id": call_id,
                "content": [result],
            }
        ],
    )


def text_block(text: str) -> BetaManagedAgentsTextBlockParam:
    return {"type": "text", "text": text}


def paper_block(paper: ChatPaper) -> BetaManagedAgentsDocumentBlockParam:
    return {
        "type": "document",
        "title": f"{paper.title} ({paper.arxiv_id})",
        "source": {"type": "text", "media_type": "text/plain", "data": paper.text},
    }
