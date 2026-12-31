"""The services every route shares, built once at startup."""

import os
from contextlib import asynccontextmanager

from src.pipeline.paper_pipeline import PaperPipeline
from src.services.anthropic_client import build_anthropic_client
from src.services.artifact_store import ArtifactStore
from src.services.arxiv_service import ArxivService
from src.services.azure_sql_metadata_service import AzureSqlMetadataService
from src.services.blob_storage_service import BlobStorageService
from src.services.local_file_storage_service import LocalFileStorageService
from src.services.metadata_store import MetadataStore
from src.services.paper_chat_agent import PaperChatAgent
from src.services.paper_library import PaperLibrary
from src.services.paper_map_service import PaperMapService
from src.services.pdf_service import PdfService
from src.services.processing_manager import ProcessingManager
from src.services.speech_service import SpeechService
from src.services.sqlite_metadata_service import SqliteMetadataService
from src.services.summary_service import SummaryService

from .config import AGENT_LOCK_FILE, DATA_DIR, STORAGE_BACKEND


class AppState:
    """Filled by `lifespan` before the first request."""

    arxiv: ArxivService
    processing: ProcessingManager
    chat_agent: PaperChatAgent
    blob_service: ArtifactStore
    metadata_service: MetadataStore
    paper_library: PaperLibrary
    paper_map: PaperMapService


state = AppState()


@asynccontextmanager
async def lifespan(_: object):
    elevenlabs_api_key = os.getenv("ELEVENLABS_API_KEY")
    if not elevenlabs_api_key:
        raise RuntimeError("Missing API key. Set ELEVENLABS_API_KEY.")
    anthropic_client = build_anthropic_client()

    papers_dir = DATA_DIR / "papers"
    if STORAGE_BACKEND == "azure":
        state.blob_service = BlobStorageService(
            account_name=os.environ["AZURE_STORAGE_ACCOUNT"]
        )
        state.metadata_service = AzureSqlMetadataService()
    else:
        state.blob_service = LocalFileStorageService(root_dir=papers_dir)
        state.metadata_service = SqliteMetadataService(DATA_DIR / "podcasts.db")

    state.paper_library = PaperLibrary(state.metadata_service, state.blob_service)
    state.paper_map = PaperMapService(
        anthropic_client, state.paper_library, state.blob_service, papers_dir
    )
    state.arxiv = ArxivService()
    state.processing = ProcessingManager(
        PaperPipeline(
            arxiv_service=state.arxiv,
            pdf_service=PdfService(),
            summary_service=SummaryService.from_lock_file(
                anthropic_client, state.paper_library, AGENT_LOCK_FILE
            ),
            speech_service=SpeechService(api_key=elevenlabs_api_key),
            papers_dir=papers_dir,
            blob_service=state.blob_service,
            metadata_service=state.metadata_service,
        ),
        on_idle=state.paper_map.get,
    )
    state.chat_agent = PaperChatAgent.from_lock_file(
        anthropic_client, state.paper_library, state.arxiv, AGENT_LOCK_FILE
    )
    yield
