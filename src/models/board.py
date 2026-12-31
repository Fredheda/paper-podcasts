"""The whiteboard that is drawn while a summary is read aloud, or in a chat answer.

An agent writes it, and paper text is untrusted, so a board is only data:
shapes from this fixed list, never markup or code.
"""

from typing import Annotated, Literal, Self

from pydantic import BaseModel, Field, FiniteFloat, model_validator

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


class _Diagram(_Step):
    x: X
    y: Y
    width: float = Field(ge=100, le=SECTION_WIDTH)
    height: float = Field(ge=100, le=SECTION_HEIGHT)


Label = Annotated[str, Field(max_length=40)]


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
    flow: bool = False
    to_section: int | None = Field(default=None, ge=0)
    """The section that the last point is in, if not the step's own."""


class EllipseStep(_Step):
    shape: Literal["ellipse", "point"]
    x: X
    y: Y
    rx: float = Field(gt=0, le=SECTION_WIDTH / 2)
    ry: float = Field(gt=0, le=SECTION_HEIGHT / 2)
    label: Label = ""


class BoxStep(_Step):
    shape: Literal["box"]
    x: X
    y: Y
    width: float = Field(gt=0, le=SECTION_WIDTH)
    height: float = Field(gt=0, le=SECTION_HEIGHT)
    filled: bool = False
    label: Label = ""


class PictureStep(_Step):
    shape: Literal["picture"]
    name: str
    x: X
    y: Y
    size: float = Field(default=130, ge=30, le=400)
    label: Label = ""


class SketchStep(_Step):
    shape: Literal["sketch"]
    paths: list[Annotated[str, Field(max_length=600)]] = Field(
        min_length=1, max_length=12
    )
    x: X
    y: Y
    size: float = Field(default=200, ge=30, le=500)
    label: Label = ""


class ChartStep(_Diagram):
    shape: Literal["chart"]
    kind: Literal["bars", "line"]
    labels: list[Label] = Field(min_length=2, max_length=10)
    values: list[FiniteFloat]
    unit: str = Field(default="", max_length=8)
    highlight: int | None = None

    @model_validator(mode="after")
    def _can_be_drawn(self) -> Self:
        if len(self.values) != len(self.labels):
            raise ValueError("a chart needs one value for each label")
        if min(self.values) < 0 or max(self.values) == 0:
            raise ValueError("a chart starts at zero")
        return self


class HeatmapStep(_Diagram):
    shape: Literal["heatmap"]
    rows: list[Label] = Field(min_length=1, max_length=10)
    columns: list[Label] = Field(min_length=1, max_length=10)
    values: list[list[Annotated[float, Field(ge=0, le=1)]]]
    highlight: tuple[int, int] | None = None

    @model_validator(mode="after")
    def _is_a_full_grid(self) -> Self:
        widths = [len(row) for row in self.values]
        if widths != [len(self.columns)] * len(self.rows):
            raise ValueError("a heat map needs one value for each cell")
        return self


class NetworkStep(_Diagram):
    shape: Literal["network"]
    layers: list[Annotated[int, Field(ge=1, le=8)]] = Field(min_length=2, max_length=6)
    labels: list[Label] = []


BoardStep = Annotated[
    TextStep
    | LineStep
    | EllipseStep
    | BoxStep
    | PictureStep
    | SketchStep
    | ChartStep
    | HeatmapStep
    | NetworkStep,
    Field(discriminator="shape"),
]


class SpokenWord(BaseModel):
    start: float
    text: str


class Board(BaseModel):
    sections: list[Annotated[str, Field(min_length=1)]] = Field(min_length=1)
    steps: list[BoardStep] = Field(min_length=1)
    captions: list[list[SpokenWord]] = []
    """The words of each spoken sentence."""
