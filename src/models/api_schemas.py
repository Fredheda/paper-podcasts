"""API request and response schemas."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from .narration import Language, Voice


class AuthorSchema(BaseModel):
    name: str


class PaperSchema(BaseModel):
    arxiv_id: str
    title: str
    authors: list[AuthorSchema]
    abstract: str
    published: datetime


class SuggestedPaperSchema(PaperSchema):
    reason: str


class SearchRequest(BaseModel):
    query: str = Field(min_length=1)
    exact_match: bool
    max_results: int = Field(ge=1, le=20)


class SearchResponse(BaseModel):
    papers: list[PaperSchema]


class EnqueueRequest(BaseModel):
    papers: list[PaperSchema]
    voice: Voice = Voice.ELARA
    language: Language = Language.ENGLISH


class EnqueueResponse(BaseModel):
    queued_count: int
    skipped_count: int


class JobSchema(BaseModel):
    arxiv_id: str
    title: str
    stage: str
    is_active: bool
    queue_position: Optional[int]
    error: Optional[str]


class JobCountsSchema(BaseModel):
    queued: int
    active: int
    completed: int
    failed: int


class JobsResponse(BaseModel):
    counts: JobCountsSchema
    jobs: list[JobSchema]


class LibraryItemSchema(BaseModel):
    title: str
    arxiv_id: str
    authors: list[AuthorSchema]
    status: str
    listen_status: str
    last_listened_at: Optional[datetime]
    arxiv_url: Optional[str]  # None for an uploaded PDF
    audio_url: Optional[str]


class LibraryContentSchema(BaseModel):
    arxiv_id: str
    summary_text: Optional[str]


class ListenStatusUpdateRequest(BaseModel):
    listen_status: Literal["listened", "unlistened"]


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1)


class ChatStreamRequest(BaseModel):
    arxiv_ids: list[str] = Field(max_length=5)
    messages: list[ChatMessage] = Field(min_length=1)
    session_id: Optional[str] = None
