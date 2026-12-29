"""The whiteboard that is drawn while a summary is read aloud.

The summary agent writes it, and paper text is untrusted, so a board is only data:
shapes from this fixed list, never markup or code.
"""

from typing import Annotated, Literal

from pydantic import BaseModel, Field

SECTION_WIDTH = 800
SECTION_HEIGHT = 500

X = Annotated[float, Field(ge=0, le=SECTION_WIDTH)]
Y = Annotated[float, Field(ge=0, le=SECTION_HEIGHT)]


class _Step(BaseModel):
    section: int = Field(ge=0)
    cue: str
    color: Literal["ink", "muted", "red", "blue", "green", "gold", "plum"] = "ink"
    start: float = 0
    """Seconds into the audio, set from the cue once the audio exists."""


class TextStep(_Step):
    shape: Literal["text"]
    x: X
    y: Y
    text: str = Field(min_length=1, max_length=60)
    size: Literal["small", "medium", "large"] = "medium"


class LineStep(_Step):
    shape: Literal["line", "arrow"]
    points: list[tuple[X, Y]] = Field(min_length=2, max_length=20)
    bend: float = Field(default=0, ge=-SECTION_HEIGHT, le=SECTION_HEIGHT)


class EllipseStep(_Step):
    shape: Literal["ellipse", "point"]
    x: X
    y: Y
    rx: float = Field(gt=0, le=SECTION_WIDTH / 2)
    ry: float = Field(gt=0, le=SECTION_HEIGHT / 2)


class BoxStep(_Step):
    shape: Literal["box"]
    x: X
    y: Y
    width: float = Field(gt=0, le=SECTION_WIDTH)
    height: float = Field(gt=0, le=SECTION_HEIGHT)
    filled: bool = False


BoardStep = Annotated[
    TextStep | LineStep | EllipseStep | BoxStep, Field(discriminator="shape")
]


class SpokenWord(BaseModel):
    start: float
    text: str


class Board(BaseModel):
    sections: list[Annotated[str, Field(min_length=1)]] = Field(min_length=1)
    steps: list[BoardStep] = Field(min_length=1)
    captions: list[list[SpokenWord]] = []
    """The words of each spoken sentence."""
