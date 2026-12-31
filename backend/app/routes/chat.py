"""Chat route: stream agent answers grounded in library papers."""

import json
import logging
from collections.abc import Iterator

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from src.models.api_schemas import ChatStreamRequest, SuggestedPaperSchema
from src.services.paper_chat_agent import (
    ChatTurn,
    ReadingPaper,
    Retrying,
    SearchingArxiv,
    SearchingLibrary,
    SessionStarted,
    SuggestedPapers,
)
from src.services.paper_library import ChatPaper
from src.services.whiteboard import DrawingStarted

from ..owner import Owner
from ..safe_errors import chat_error_message, redact
from ..state import state

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chat", tags=["chat"])


def _load_paper(owner: str, arxiv_id: str) -> ChatPaper:
    paper = state.paper_library.read(owner, arxiv_id)
    if paper is None:
        raise HTTPException(status_code=404, detail=f"No extracted text for {arxiv_id}")
    return paper


def _suggested(suggested: SuggestedPapers) -> list[dict]:
    return [
        SuggestedPaperSchema.model_validate(
            {**vars(item.paper), "reason": item.reason}, from_attributes=True
        ).model_dump(mode="json")
        for item in suggested.papers
    ]


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


@router.post("/stream")
def stream_chat(owner: Owner, payload: ChatStreamRequest) -> StreamingResponse:
    papers = [_load_paper(owner, arxiv_id) for arxiv_id in payload.arxiv_ids]
    messages: list[ChatTurn] = [
        {"role": m.role, "content": m.content} for m in payload.messages
    ]

    def event_stream() -> Iterator[str]:
        try:
            yield _sse("status", {"status": "thinking"})
            for item in state.chat_agent.stream_answer(
                owner, papers, messages, payload.session_id
            ):
                if isinstance(item, SessionStarted):
                    yield _sse("session", {"session_id": item.session_id})
                elif isinstance(item, Retrying):
                    yield _sse("status", {"status": "retrying"})
                elif isinstance(item, SearchingLibrary):
                    yield _sse("status", {"status": "searching"})
                elif isinstance(item, ReadingPaper):
                    yield _sse("status", {"status": "reading", "paper": item.title})
                elif isinstance(item, SearchingArxiv):
                    yield _sse("status", {"status": "searching_arxiv"})
                elif isinstance(item, SuggestedPapers):
                    yield _sse("papers", {"papers": _suggested(item)})
                elif isinstance(item, DrawingStarted):
                    yield _sse("drawing", {"title": item.title})
                elif isinstance(item, str):
                    yield _sse("token", {"text": item})
                else:
                    yield _sse("step", item.model_dump(mode="json"))
            yield _sse("done", {})
        except Exception as exc:
            logger.error(
                "Chat stream failed: %s", redact(f"{type(exc).__name__}: {exc}")
            )
            yield _sse("error", {"message": chat_error_message(exc)})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
