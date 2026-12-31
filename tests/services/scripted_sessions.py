"""A scripted Managed Agents API, for tests that use the real SDK client."""

import json
from typing import Any

import httpx2
from anthropic import Anthropic

NOW = "2026-12-25T00:00:00Z"


def idle(reason: str) -> dict[str, Any]:
    return {
        "type": "session.status_idle",
        "id": "sevt_idle",
        "processed_at": NOW,
        "stop_reason": {"type": reason},
    }


def message(text: str) -> dict[str, Any]:
    return {
        "type": "agent.message",
        "id": "sevt_msg",
        "processed_at": NOW,
        "content": [{"type": "text", "text": text}],
    }


def tool_call(number: int, name: str, **tool_input: Any) -> dict[str, Any]:
    return {
        "type": "agent.custom_tool_use",
        "id": f"sevt_tool_{number}",
        "name": name,
        "input": tool_input,
        "processed_at": NOW,
    }


class ScriptedApi:
    def __init__(
        self, *turns: list[dict[str, Any]], session: dict[str, Any] | None = None
    ) -> None:
        self.turns = iter(turns)
        self.session = {
            "id": "sesn_old",
            "agent": {"id": "agent_1"},
            "metadata": {"owner": "fred", "papers": "2501.00001"},
            **(session or {}),
        }
        self.created: list[dict[str, Any]] = []
        self.sent: list[tuple[str, list[dict[str, Any]]]] = []
        self.answered: list[str | None] = []
        self.calls: list[str] = []

    def __call__(self, request: httpx2.Request) -> httpx2.Response:
        path = request.url.path
        if path.endswith("/events/stream"):
            self.calls.append("stream")
            body = "".join(
                f"event: {event['type']}\ndata: {json.dumps(event)}\n\n"
                for event in next(self.turns)
            )
            return httpx2.Response(
                200, text=body, headers={"content-type": "text/event-stream"}
            )
        if path.endswith("/events"):
            self.calls.append("send")
            event = json.loads(request.content)["events"][0]
            self.sent.append((path.split("/")[3], event["content"]))
            self.answered.append(event.get("custom_tool_use_id"))
            return httpx2.Response(200, json={"data": []})
        if request.method == "POST":
            self.created.append(json.loads(request.content))
            return httpx2.Response(200, json={**self.session, "id": "sesn_new"})
        return httpx2.Response(200, json=self.session)

    def client(self) -> Anthropic:
        return Anthropic(
            api_key="test",
            http_client=httpx2.Client(transport=httpx2.MockTransport(self)),
        )
