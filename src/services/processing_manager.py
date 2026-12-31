"""Background queue that runs papers through the pipeline."""

import logging
import threading
from collections.abc import Callable
from dataclasses import dataclass, replace
from queue import SimpleQueue
from typing import Optional

from ..models.narration import Narration
from ..models.paper import Paper
from ..pipeline.paper_pipeline import PaperPipeline
from .pdf_service import UnreadablePdfError

logger = logging.getLogger(__name__)

WORKERS = 5

# The order in which the queue is listed.
_STAGES = [
    "downloading",
    "extracting",
    "summarizing",
    "generating_audio",
    "queued",
    "failed",
    "completed",
]
_FINISHED = {"failed", "completed"}


@dataclass
class ProcessingJob:
    owner: str
    arxiv_id: str
    title: str
    stage: str = "queued"
    queue_position: Optional[int] = None
    error: Optional[str] = None

    @property
    def key(self) -> tuple[str, str]:
        return self.owner, self.arxiv_id

    @property
    def is_active(self) -> bool:
        return self.stage != "queued" and self.stage not in _FINISHED


class ProcessingManager:
    """Processes several papers at once and tracks each one's stage."""

    def __init__(
        self, pipeline: PaperPipeline, on_idle: Callable[[str], object]
    ) -> None:
        """`on_idle` gets an owner whose last waiting or active job has ended."""
        self._pipeline = pipeline
        self._on_idle = on_idle
        # Insertion order is queue order for waiting jobs, and the order they
        # ended for finished ones.
        self._jobs: dict[tuple[str, str], ProcessingJob] = {}
        self._queue: SimpleQueue[tuple[str, Paper, Narration]] = SimpleQueue()
        self._lock = threading.Lock()
        for _ in range(WORKERS):
            threading.Thread(target=self._work, daemon=True).start()

    def enqueue(self, owner: str, paper: Paper, narration: Narration) -> bool:
        """Queue a paper for its owner. Returns False if it is already queued or active."""
        with self._lock:
            job = self._jobs.get((owner, paper.arxiv_id))
            if job and job.stage not in _FINISHED:
                return False
            self._put_last(ProcessingJob(owner, paper.arxiv_id, paper.title))
            self._queue.put((owner, paper, narration))
        return True

    def enqueue_upload(
        self, owner: str, paper: Paper, narration: Narration, pdf: bytes
    ) -> bool:
        """Queue an uploaded PDF. Returns False if it is already queued or active."""
        self._pipeline.save_upload(owner, paper, pdf)
        return self.enqueue(owner, paper, narration)

    def get_jobs(self, owner: str) -> list[ProcessingJob]:
        """Return a snapshot of the owner's jobs: active, then waiting, then finished.

        A queue position counts everyone's waiting jobs: all share the workers.
        """
        own = []
        position = 0
        with self._lock:
            for job in self._jobs.values():
                queued = job.stage == "queued"
                if queued:
                    position += 1
                if job.owner == owner:
                    own.append(
                        replace(job, queue_position=position if queued else None)
                    )
        return sorted(own, key=lambda job: _STAGES.index(job.stage))

    def is_busy(self, owner: str) -> bool:
        with self._lock:
            return any(
                job.owner == owner and job.stage not in _FINISHED
                for job in self._jobs.values()
            )

    def _work(self) -> None:
        while True:
            owner, paper, narration = self._queue.get()
            job = self._jobs[owner, paper.arxiv_id]

            def set_stage(stage: str, job: ProcessingJob = job) -> None:
                with self._lock:
                    job.stage = stage

            try:
                self._pipeline.process_paper(owner, paper, narration, set_stage)
                end = replace(job, stage="completed")
            except UnreadablePdfError:
                logger.warning("No readable text in %s", paper.arxiv_id)
                end = replace(
                    job,
                    stage="failed",
                    error="No text could be read from this PDF, so nothing was made. "
                    "It may be a scan, or locked with a password.",
                )
            except Exception:
                logger.exception("Processing failed for %s", paper.arxiv_id)
                end = replace(
                    job,
                    stage="failed",
                    error="Processing failed. Check server logs for details.",
                )
            with self._lock:
                self._put_last(end)
            if not self.is_busy(owner):
                try:
                    self._on_idle(owner)
                except Exception:
                    logger.exception("Work after the last job failed")

    def _put_last(self, job: ProcessingJob) -> None:
        self._jobs.pop(job.key, None)
        self._jobs[job.key] = job
