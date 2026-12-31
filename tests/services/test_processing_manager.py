"""Tests for the queue: what happens once an owner's papers are done."""

from queue import SimpleQueue
from threading import Event
from time import sleep
from typing import Any
from unittest.mock import create_autospec

from src.models.narration import Narration
from src.models.paper import Paper
from src.pipeline.paper_pipeline import PaperPipeline
from src.services.processing_manager import ProcessingManager


def test_papers_queued_together_cost_one_map() -> None:
    release = Event()
    calls: SimpleQueue[list[str]] = SimpleQueue()

    def process(_owner: str, paper: Paper, *_: Any) -> None:
        if paper.arxiv_id == "held":
            release.wait(5)

    def on_idle(owner: str) -> None:
        calls.put([job.stage for job in manager.get_jobs(owner)])

    pipeline = create_autospec(PaperPipeline, instance=True)
    pipeline.process_paper.side_effect = process
    manager = ProcessingManager(pipeline, on_idle)
    for arxiv_id in ("held", "quick"):
        paper = create_autospec(Paper, instance=True, arxiv_id=arxiv_id, title="")
        manager.enqueue("fred", paper, create_autospec(Narration, instance=True))
    while not any(job.stage == "completed" for job in manager.get_jobs("fred")):
        sleep(0.01)
    release.set()

    assert calls.get(timeout=5) == ["completed", "completed"]
