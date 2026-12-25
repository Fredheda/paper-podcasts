"""Application service lifecycle and shared runtime state.

Why this exists:
- FastAPI route handlers should not build heavyweight services per request.
- We initialize services once at startup and expose them through a tiny state object.
"""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from typing import Optional

from anthropic import Anthropic
from fastapi import HTTPException

from src.pipeline.paper_pipeline import PaperPipeline
from src.services.artifact_store import ArtifactStore
from src.services.arxiv_service import ArxivService
from src.services.audio_service import AudioService
from src.services.azure_sql_metadata_service import AzureSqlMetadataService
from src.services.blob_storage_service import BlobStorageService
from src.services.llm_providers import ClaudeProvider
from src.services.llm_service import LLMService
from src.services.local_file_storage_service import LocalFileStorageService
from src.services.metadata_store import MetadataStore
from src.services.paper_chat_agent import PaperChatAgent
from src.services.pdf_service import PdfService
from src.services.processing_manager import ProcessingManager
from src.services.sqlite_metadata_service import SqliteMetadataService
from src.services.tts_providers import OpenAITTSProvider

from .config import (
    AGENT_LOCK_FILE,
    DATA_DIR,
    DEFAULT_MAX_CONCURRENT,
    PROMPTS_DIR,
    STORAGE_BACKEND,
)

logger = logging.getLogger(__name__)


class AppState:
    """Holds long-lived services for the app process."""

    def __init__(self) -> None:
        self.arxiv: Optional[ArxivService] = None
        self.pipeline: Optional[PaperPipeline] = None
        self.processing: Optional[ProcessingManager] = None
        self.chat_agent: Optional[PaperChatAgent] = None
        self.blob_service: Optional[ArtifactStore] = None
        self.metadata_service: Optional[MetadataStore] = None


state = AppState()


def require_state() -> tuple[ArxivService, ProcessingManager]:
    """Guard helper for routes that need initialized services."""
    if state.arxiv is None or state.processing is None:
        raise HTTPException(
            status_code=503, detail="Backend services are not initialized"
        )
    return state.arxiv, state.processing


def require_storage() -> tuple[MetadataStore, ArtifactStore]:
    """Guard helper for routes that read the metadata and artifact stores."""
    if state.metadata_service is None or state.blob_service is None:
        raise HTTPException(
            status_code=503, detail="Backend services are not initialized"
        )
    return state.metadata_service, state.blob_service


@asynccontextmanager
async def lifespan(_: object):
    """Build all shared services once on startup and tear down on shutdown."""
    anthropic_api_key = os.getenv("ANTHROPIC_API_KEY")
    openai_api_key = os.getenv("OPENAI_API_KEY")

    # Fail startup early if a required secret is missing.
    if not anthropic_api_key:
        raise RuntimeError("Missing API key. Set ANTHROPIC_API_KEY.")
    if not openai_api_key:
        raise RuntimeError("Missing API key. Set OPENAI_API_KEY.")

    arxiv_service = ArxivService()
    pdf_service = PdfService()
    llm_service = LLMService(
        provider=ClaudeProvider(api_key=anthropic_api_key), prompts_dir=str(PROMPTS_DIR)
    )
    tts_provider = OpenAITTSProvider(api_key=openai_api_key)
    audio_service = AudioService(provider=tts_provider)

    blob_service: ArtifactStore
    metadata_service: MetadataStore
    if STORAGE_BACKEND == "azure":
        blob_service = BlobStorageService(
            account_name=os.environ["AZURE_STORAGE_ACCOUNT"]
        )
        metadata_service = AzureSqlMetadataService()
    else:
        blob_service = LocalFileStorageService(root_dir=DATA_DIR / "papers")
        metadata_service = SqliteMetadataService(db_path=DATA_DIR / "podcasts.db")

    chat_agent = PaperChatAgent.from_lock_file(
        Anthropic(api_key=anthropic_api_key), AGENT_LOCK_FILE
    )
    if chat_agent is None:
        logger.warning("Paper chat is off: %s has no chat agent", AGENT_LOCK_FILE.name)

    pipeline = PaperPipeline(
        arxiv_service=arxiv_service,
        pdf_service=pdf_service,
        llm_service=llm_service,
        audio_service=audio_service,
        storage_dir=DATA_DIR,
        blob_service=blob_service,
        metadata_service=metadata_service,
    )

    state.arxiv = arxiv_service
    state.pipeline = pipeline
    state.processing = ProcessingManager(
        pipeline, max_concurrent=DEFAULT_MAX_CONCURRENT
    )
    state.chat_agent = chat_agent
    state.blob_service = blob_service
    state.metadata_service = metadata_service

    logger.info(
        "Backend initialized with data dir: %s, storage backend: %s",
        DATA_DIR,
        STORAGE_BACKEND,
    )

    try:
        yield
    finally:
        if state.processing:
            state.processing.shutdown()
