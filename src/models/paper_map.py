"""How the papers of one library relate, as Claude sees it.

Paper text is untrusted, so a map is only data that the page shows as text.
"""

from typing import Literal

from pydantic import BaseModel


class MapPaper(BaseModel):
    arxiv_id: str
    label: str


class Topic(BaseModel):
    name: str
    papers: list[MapPaper]


class Relation(BaseModel):
    source: str
    target: str
    kind: Literal["builds_on", "challenges", "alternative"]
    reason: str


class PaperMap(BaseModel):
    topics: list[Topic]
    relations: list[Relation]
