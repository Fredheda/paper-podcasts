"""Search and queue routes: find papers, queue them, poll their progress."""

from fastapi import APIRouter

from src.models.api_schemas import (
    EnqueueRequest,
    EnqueueResponse,
    JobCountsSchema,
    JobsResponse,
    SearchRequest,
    SearchResponse,
)
from src.models.narration import Narration
from src.models.paper import Author, Paper

from ..state import state

router = APIRouter(prefix="/api", tags=["jobs"])


@router.post("/search")
def search_papers(payload: SearchRequest) -> SearchResponse:
    papers = state.arxiv.search_by_topic(
        topic=payload.query,
        exact=payload.exact_match,
        max_results=payload.max_results,
    )
    return SearchResponse.model_validate({"papers": papers}, from_attributes=True)


@router.post("/jobs/enqueue")
def enqueue_jobs(payload: EnqueueRequest) -> EnqueueResponse:
    narration = Narration(payload.voice, payload.language)
    queued = [
        state.processing.enqueue(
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


@router.get("/jobs")
def get_jobs() -> JobsResponse:
    jobs = state.processing.get_jobs()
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
