"""Turns one paper into a summary, its audio and its whiteboard."""

import logging
from collections.abc import Callable
from pathlib import Path
from tempfile import NamedTemporaryFile

from ..models.artifacts import PaperArtifacts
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
        path = self.papers_dir / PaperArtifacts(owner, paper.artifact_name).pdf
        if path.exists():  # The same file: the ID is a hash of it
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        # Concurrent submissions of the same file must see a complete PDF.
        with NamedTemporaryFile(dir=path.parent, delete_on_close=False) as pending:
            pending.write(pdf)
            pending.close()
            Path(pending.name).replace(path)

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
        files = PaperArtifacts(owner, paper.artifact_name)
        pdf_path = self.papers_dir / files.pdf

        try:
            workflow.start_download()
            on_stage(paper.status)
            if not paper.is_upload:
                pdf_path.parent.mkdir(parents=True, exist_ok=True)
                self.arxiv.download_paper(paper, pdf_path)
            self.blob_service.upload_file(files.pdf, pdf_path)
            workflow.complete_download()
            self._save(owner, paper)

            workflow.start_extract()
            on_stage(paper.status)
            text = self.pdf.extract(pdf_path)
            self._write(files.extract, text.encode())
            if paper.is_upload:
                # The agents choose library papers by title and abstract
                paper.abstract = text[:UPLOAD_ABSTRACT_LENGTH]
            workflow.complete_extract()
            self._save(owner, paper)

            workflow.start_summarize()
            on_stage(paper.status)
            summary = self.summaries.summarize(owner, paper, text, narration.language)
            self._write(files.summary, summary.html.encode())
            workflow.complete_summarize()
            self._save(owner, paper)

            workflow.start_audio_generation()
            on_stage(paper.status)
            speech = self.speech.generate_audio(summary.html, narration)
            self._write(files.audio, speech.audio)
            board = (
                time_board(summary.board, speech.spoken)
                if summary.board and speech.spoken
                else None
            )
            # Also without a board, or an earlier one would play with the new audio
            self._write(
                files.board,
                board.model_dump_json().encode() if board else b"null",
            )
            workflow.complete_audio_generation()
            self._save(owner, paper)

            workflow.finalize()
            self._save(owner, paper)
        except Exception:
            workflow.mark_failed()
            try:
                self._save(owner, paper)
            except Exception:
                # Preserve the stage error even when storage is still unavailable.
                logger.exception("Could not record failure for %s", paper.arxiv_id)
            raise

    def _write(self, key: str, data: bytes) -> None:
        path = self.papers_dir / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        self.blob_service.upload_file(key, path)

    def _save(self, owner: str, paper: Paper) -> None:
        self.metadata_service.upsert_paper(owner, paper)
