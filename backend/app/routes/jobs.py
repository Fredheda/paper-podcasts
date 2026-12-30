"""Search and queue routes: find or upload papers, queue them, poll their progress."""

import hashlib
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Form, HTTPException, UploadFile

from src.models.api_schemas import (
    EnqueueRequest,
    EnqueueResponse,
    JobCountsSchema,
    JobsResponse,
    SearchRequest,
    SearchResponse,
)
from src.models.narration import Language, Narration, Voice
from src.models.paper import UPLOAD_PREFIX, Author, Paper

from ..owner import Owner
from ..state import state

router = APIRouter(prefix="/api", tags=["jobs"])

MAX_UPLOAD_BYTES = 30 * 1024 * 1024  # The backend has 0.5 GB of memory


@router.post("/search")
def search_papers(payload: SearchRequest) -> SearchResponse:
    papers = state.arxiv.search_by_topic(
        topic=payload.query,
        exact=payload.exact_match,
        max_results=payload.max_results,
    )
    return SearchResponse.model_validate({"papers": papers}, from_attributes=True)


@router.post("/jobs/enqueue")
def enqueue_jobs(owner: Owner, payload: EnqueueRequest) -> EnqueueResponse:
    narration = Narration(payload.voice, payload.language)
    queued = [
        state.processing.enqueue(
            owner,
            Paper(
                arxiv_id=paper.arxiv_id,
                title=paper.title,
                authors=[Author(name=author.name) for author in paper.authors],
                abstract=paper.abstract,
                published=paper.published,
            ),
            narration,
        )
        for paper in payload.papers
    ]
    return EnqueueResponse(
        queued_count=queued.count(True), skipped_count=queued.count(False)
    )


@router.post("/jobs/upload")
def upload_pdf(
    owner: Owner,
    file: UploadFile,
    title: Annotated[str, Form(min_length=1, max_length=500)],
    voice: Annotated[Voice, Form()],
    language: Annotated[Language, Form()],
) -> EnqueueResponse:
    """Queue an uploaded PDF. The same file again replaces its earlier version."""
    pdf = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(pdf) > MAX_UPLOAD_BYTES or b"%PDF-" not in pdf[:1024]:
        raise HTTPException(status_code=422, detail="Not a PDF of at most 30 MB")
    paper = Paper(
        # 31 characters: the database column holds 32
        arxiv_id=UPLOAD_PREFIX + hashlib.sha256(pdf).hexdigest()[:24],
        title=title,
        authors=[],
        abstract="",
        published=datetime.now(),
    )
    queued = state.processing.enqueue_upload(
        owner, paper, Narration(voice, language), pdf
    )
    return EnqueueResponse(queued_count=int(queued), skipped_count=int(not queued))


@router.get("/jobs")
def get_jobs(owner: Owner) -> JobsResponse:
    jobs = state.processing.get_jobs(owner)
    stages = [job.stage for job in jobs]
    counts = JobCountsSchema(
        queued=stages.count("queued"),
        active=sum(job.is_active for job in jobs),
        completed=stages.count("completed"),
        failed=stages.count("failed"),
    )
    return JobsResponse.model_validate(
        {"counts": counts, "jobs": jobs}, from_attributes=True
    )
