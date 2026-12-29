"""Chat route: stream agent answers grounded in selected library papers."""

import json
import logging
from collections.abc import Iterator

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from src.models.api_schemas import ChatStreamRequest
from src.services.paper_chat_agent import (
    ChatPaper,
    ChatTurn,
    Retrying,
    SessionStarted,
)

from ..safe_errors import chat_error_message, redact
from ..state import state

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chat", tags=["chat"])


def _load_paper(arxiv_id: str) -> ChatPaper:
    """Load a paper's title and extracted markdown; raises 404 if missing."""
    paper = state.metadata_service.get_paper(arxiv_id)
    if paper is None:
        raise HTTPException(status_code=404, detail=f"No extracted text for {arxiv_id}")

    cleaned_title = paper["cleaned_title"]
    extract_path = f"{cleaned_title}/extracted/{cleaned_title}.md"
    if not state.blob_service.exists(extract_path):
        raise HTTPException(status_code=404, detail=f"No extracted text for {arxiv_id}")

    text = state.blob_service.download(extract_path).decode("utf-8")
    return ChatPaper(arxiv_id=arxiv_id, title=paper["title"], text=text)


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


@router.post("/stream")
def stream_chat(payload: ChatStreamRequest) -> StreamingResponse:
    chat_agent = state.chat_agent
    if chat_agent is None:
        raise HTTPException(status_code=503, detail="Chat is not configured")

    papers = [_load_paper(arxiv_id) for arxiv_id in payload.arxiv_ids]
    messages: list[ChatTurn] = [
        {"role": m.role, "content": m.content} for m in payload.messages
    ]

    def event_stream() -> Iterator[str]:
        try:
            yield _sse("status", {"status": "reading"})
            for item in chat_agent.stream_answer(papers, messages, payload.session_id):
                if isinstance(item, SessionStarted):
                    yield _sse("session", {"session_id": item.session_id})
                elif isinstance(item, Retrying):
                    yield _sse("status", {"status": "retrying"})
                else:
                    yield _sse("token", {"text": item})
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
