"""Turns one paper into a summary, its audio and its whiteboard."""

import logging
from collections.abc import Callable
from pathlib import Path

from ..models.narration import Narration
from ..models.paper import Paper
from ..services.artifact_store import ArtifactStore
from ..services.arxiv_service import ArxivService
from ..services.metadata_store import MetadataStore
from ..services.pdf_service import PdfService
from ..services.speech_service import SpeechService
from ..services.summary_service import SummaryService
from ..services.whiteboard import time_board
from .paper_workflow import PaperWorkflow

logger = logging.getLogger(__name__)

UPLOAD_ABSTRACT_LENGTH = 1500


class PaperPipeline:
    """Runs download, extract, summarize and audio, in that order."""

    def __init__(
        self,
        arxiv_service: ArxivService,
        pdf_service: PdfService,
        summary_service: SummaryService,
        speech_service: SpeechService,
        papers_dir: Path,
        blob_service: ArtifactStore,
        metadata_service: MetadataStore,
    ) -> None:
        self.arxiv = arxiv_service
        self.pdf = pdf_service
        self.summaries = summary_service
        self.speech = speech_service
        self.papers_dir = papers_dir
        self.blob_service = blob_service
        self.metadata_service = metadata_service

    def save_upload(self, owner: str, paper: Paper, pdf: bytes) -> None:
        """Keep an uploaded PDF until `process_paper` runs."""
        path = self._pdf_path(owner, paper)
        if path.exists():  # The same file: the ID is a hash of it
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(pdf)

    def process_paper(
        self,
        owner: str,
        paper: Paper,
        narration: Narration,
        on_stage: Callable[[str], None],
    ) -> None:
        """Run every stage; `on_stage` gets the paper's status as each one starts.

        A stage that fails marks the paper as failed and raises.
        """
        workflow = PaperWorkflow(paper, state_field="status")
        name = paper.cleaned_title
        pdf_path = self._pdf_path(owner, paper)
        folder = pdf_path.parent

        try:
            workflow.start_download()
            on_stage(paper.status)
            if not paper.is_upload:
                folder.mkdir(parents=True, exist_ok=True)
                self.arxiv.download_paper(paper, pdf_path)
            self._upload(pdf_path)
            workflow.complete_download()
            self._save(owner, paper)

            workflow.start_extract()
            on_stage(paper.status)
            text = self.pdf.extract(pdf_path)
            self._write(folder / "extracted" / f"{name}.md", text.encode())
            if paper.is_upload:
                # The agents choose library papers by title and abstract
                paper.abstract = text[:UPLOAD_ABSTRACT_LENGTH]
            workflow.complete_extract()
            self._save(owner, paper)

            workflow.start_summarize()
            on_stage(paper.status)
            summary = self.summaries.summarize(owner, paper, text, narration.language)
            self._write(
                folder / "summaries" / f"summary_{name}.txt", summary.html.encode()
            )
            workflow.complete_summarize()
            self._save(owner, paper)

            workflow.start_audio_generation()
            on_stage(paper.status)
            speech = self.speech.generate_audio(summary.html, narration)
            self._write(folder / "audio" / f"{name}.mp3", speech.audio)
            board = (
                time_board(summary.board, speech.spoken)
                if summary.board and speech.spoken
                else None
            )
            # Also without a board, or an earlier one would play with the new audio
            self._write(
                folder / "board" / f"{name}.json",
                board.model_dump_json().encode() if board else b"null",
            )
            workflow.complete_audio_generation()
            self._save(owner, paper)

            workflow.finalize()
            self._save(owner, paper)
        except Exception:
            workflow.mark_failed()
            self._save(owner, paper)
            raise

    def _pdf_path(self, owner: str, paper: Paper) -> Path:
        name = paper.cleaned_title
        return self.papers_dir / owner / name / f"{name}.pdf"

    def _write(self, path: Path, data: bytes) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        self._upload(path)

    def _upload(self, path: Path) -> None:
        """Copy a file from the container's disk, which is lost, to the store."""
        try:
            blob_path = path.relative_to(self.papers_dir).as_posix()
            self.blob_service.upload_file(blob_path, path)
        except Exception as e:
            logger.warning(f"Failed to upload {path} to the artifact store: {e}")

    def _save(self, owner: str, paper: Paper) -> None:
        try:
            self.metadata_service.upsert_paper(owner, paper)
        except Exception as e:
            logger.warning(f"Failed to save paper metadata: {e}")
