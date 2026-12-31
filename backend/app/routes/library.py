"""Library routes: papers, summaries, audio, whiteboards and listen state."""

import json
import logging
import re
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import Response

from src.models.api_schemas import (
    LibraryContentSchema,
    LibraryItemSchema,
    ListenStatusUpdateRequest,
)
from src.models.artifacts import PaperArtifacts
from src.models.paper import UPLOAD_PREFIX
from src.models.paper_map import PaperMap

from ..owner import Owner
from ..safe_errors import redact
from ..state import state

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/library", tags=["library"])


def _library_item(row: dict[str, Any]) -> LibraryItemSchema:
    arxiv_id = row["arxiv_id"]
    has_audio = row["status"] in {"audio_generated", "completed"}
    return LibraryItemSchema(
        title=row["title"],
        arxiv_id=arxiv_id,
        authors=json.loads(row["authors"]),
        status=row["status"],
        listen_status=row["listen_status"],
        last_listened_at=row["last_listened_at"],
        arxiv_url=None
        if arxiv_id.startswith(UPLOAD_PREFIX)
        else f"https://arxiv.org/abs/{arxiv_id}",
        audio_url=f"/api/library/{arxiv_id}/audio" if has_audio else None,
    )


def _get_paper(owner: str, arxiv_id: str) -> dict[str, Any]:
    paper = state.metadata_service.get_paper(owner, arxiv_id)
    if paper is None:
        raise HTTPException(status_code=404, detail="Paper not found")
    return paper


def _artifacts(owner: str, arxiv_id: str) -> PaperArtifacts:
    return PaperArtifacts(owner, _get_paper(owner, arxiv_id)["cleaned_title"])


@router.get("")
def get_library(owner: Owner) -> list[LibraryItemSchema]:
    return [_library_item(row) for row in state.metadata_service.list_papers(owner)]


@router.get("/map")
def get_paper_map(owner: Owner) -> PaperMap:
    """Return how the papers relate. Takes up to minutes when it must be drawn."""
    return _paper_map(owner, more_coming=state.processing.is_busy(owner))


@router.post("/map")
def redraw_paper_map(owner: Owner) -> PaperMap:
    """Draw the map again, also when the papers are the same."""
    return _paper_map(owner, redraw=True)


def _paper_map(owner: str, **how: bool) -> PaperMap:
    try:
        return state.paper_map.get(owner, **how)
    except Exception as exc:
        logger.error("Paper map failed: %s", redact(f"{type(exc).__name__}: {exc}"))
        raise HTTPException(status_code=502, detail="The map failed") from None


@router.get("/{arxiv_id}/content")
def get_library_content(owner: Owner, arxiv_id: str) -> LibraryContentSchema:
    """Return the summary, or null while the paper has none yet."""
    path = _artifacts(owner, arxiv_id).summary
    blobs = state.blob_service
    text = blobs.download(path).decode("utf-8") if blobs.exists(path) else None
    return LibraryContentSchema(arxiv_id=arxiv_id, summary_text=text)


@router.get("/{arxiv_id}/board")
def get_library_board(owner: Owner, arxiv_id: str) -> Response:
    """Return the whiteboard (`Board`), or null for a paper that has none."""
    path = _artifacts(owner, arxiv_id).board
    blobs = state.blob_service
    board = blobs.download(path) if blobs.exists(path) else b"null"
    return Response(board, media_type="application/json")


def _byte_range(header: str, total: int) -> tuple[int, int] | None:
    """Inclusive bounds for a single byte range, including suffix requests."""
    match = re.fullmatch(r"bytes=([0-9]*)-([0-9]*)", header.strip(), re.IGNORECASE)
    if not match or not total:
        return None
    first, last = match.groups()
    try:
        if first:
            start = int(first)
            end = min(int(last), total - 1) if last else total - 1
        else:
            start = max(0, total - int(last))
            end = total - 1
    except ValueError:
        return None
    return (start, end) if start <= end else None


@router.get("/{arxiv_id}/audio")
def stream_library_audio(
    owner: Owner,
    arxiv_id: str,
    range: str | None = Header(default=None),
) -> Response:
    """Serve generated MP3 for one paper, honoring HTTP Range requests.

    Mobile Safari's audio pipeline requires byte-range support (206 partial
    content, Accept-Ranges, a real Content-Length) to manage buffering
    across network interruptions -- e.g. when the screen locks and the
    connection is throttled. Without it, any reconnect forces a full
    re-fetch from byte 0, which surfaces as playback randomly restarting
    from the beginning, and unreliable end-of-stream detection, which can
    look like looping. Files here are a few MB at most, so loading fully
    into memory to slice is simplest and safe.
    """
    audio_path = _artifacts(owner, arxiv_id).audio
    if not state.blob_service.exists(audio_path):
        raise HTTPException(status_code=404, detail="Audio not found for this paper")

    data = state.blob_service.download(audio_path)
    total = len(data)

    if range is None:
        return Response(
            content=data,
            media_type="audio/mpeg",
            headers={"Accept-Ranges": "bytes", "Content-Length": str(total)},
        )

    bounds = _byte_range(range, total)
    if bounds is None:
        return Response(status_code=416, headers={"Content-Range": f"bytes */{total}"})

    start, end = bounds
    chunk = data[start : end + 1]
    return Response(
        content=chunk,
        status_code=206,
        media_type="audio/mpeg",
        headers={
            "Accept-Ranges": "bytes",
            "Content-Range": f"bytes {start}-{end}/{total}",
            "Content-Length": str(len(chunk)),
        },
    )


@router.post("/{arxiv_id}/listen")
def update_listen_status(
    owner: Owner, arxiv_id: str, payload: ListenStatusUpdateRequest
) -> LibraryItemSchema:
    """Persist listened/unlistened and return the updated library row."""
    _get_paper(owner, arxiv_id)
    last_listened_at = datetime.now() if payload.listen_status == "listened" else None
    state.metadata_service.update_listen_status(
        owner, arxiv_id, payload.listen_status, last_listened_at
    )
    return _library_item(_get_paper(owner, arxiv_id))
