"""Reads the whiteboards that the agents write, and times one to the audio."""

import json
import logging
import re
from collections.abc import Generator, Iterator
from dataclasses import dataclass
from typing import Any

from pydantic import TypeAdapter, ValidationError

from ..models.board import Board, BoardStep, SpokenWord
from .speech_service import SpokenCharacter

logger = logging.getLogger(__name__)

BOARD_START = "<board>"
BOARD_END = "</board>"

_step_adapter: TypeAdapter[BoardStep] = TypeAdapter(BoardStep)


def parse_board(raw: str) -> Board | None:
    """Return the board in `raw`, without the steps that break the format.

    None if there is no usable board: the summary and audio do without.
    """
    try:
        data = json.loads(raw)
        sections = data["sections"]
        steps = [
            step
            for item in data["steps"]
            if (step := _parse_step(item))
            and max(step.section, getattr(step, "to_section", None) or 0)
            < len(sections)
        ]
        return Board(sections=sections, steps=steps)
    except (ValueError, KeyError, TypeError) as e:
        logger.warning(f"No usable whiteboard: {type(e).__name__}")
        return None


def _parse_step(item: Any) -> BoardStep | None:
    try:
        return _step_adapter.validate_python(item)
    except ValidationError as e:
        logger.warning(f"Skipped a whiteboard step: {e.errors()[0]['type']}")
        return None


@dataclass(frozen=True)
class DrawingStarted:
    title: str


type AnswerPart = str | DrawingStarted | BoardStep


class AnswerReader:
    """Takes the drawings out of a chat answer while it is being written.

    A drawing is `<board>` with its title, one step as JSON on each line, and
    `</board>`. Each step comes out as soon as its line is complete.
    """

    def __init__(self) -> None:
        self._unread = ""
        self._drawing = False

    def read(self, chunk: str) -> Iterator[AnswerPart]:
        self._unread += chunk
        waiting = False
        while self._unread and not waiting:
            waiting = yield from (
                self._read_drawing() if self._drawing else self._read_text()
            )

    def _read_text(self) -> Generator[AnswerPart, None, bool]:
        """Read up to the next drawing. True if the next chunk is needed."""
        text, tag, rest = self._unread.partition(BOARD_START)
        if not tag:
            # The tag can be split between two chunks.
            end = text.rfind("<")
            if end < 0 or not BOARD_START.startswith(text[end:]):
                end = len(text)
            text, rest = text[:end], text[end:]
        if text:
            yield text
        title, line_break, steps = rest.partition("\n")
        if not tag or not line_break:
            self._unread = tag + rest
            return True
        self._unread = steps
        self._drawing = True
        yield DrawingStarted(title.strip())
        return False

    def _read_drawing(self) -> Generator[AnswerPart, None, bool]:
        """Read one step or the end. True if the next chunk is needed."""
        self._unread = self._unread.lstrip()
        if self._unread.startswith("{"):
            line_end = re.search(rf"\n|(?={BOARD_END})", self._unread)
            if not line_end:
                return True
            line = self._unread[: line_end.start()]
            self._unread = self._unread[line_end.end() :]
            if step := _parse_line(line):
                yield step
            return False
        if BOARD_END.startswith(self._unread) and self._unread != BOARD_END:
            return True
        # Words instead of a step mean that the end tag was forgotten.
        self._drawing = False
        self._unread = self._unread.removeprefix(BOARD_END)
        return False


def _parse_line(line: str) -> BoardStep | None:
    try:
        item = json.loads(line)
    except ValueError:
        logger.warning("Skipped a line of a drawing that is not JSON")
        return None
    # A drawing is a single section and has no voice to follow.
    return _parse_step(item | {"section": 0, "cue": ""})


def time_board(board: Board, spoken: list[SpokenCharacter]) -> Board:
    """Start each step when its cue is spoken, and add the spoken sentences.

    A step whose cue is not in the text starts with the step before it.
    """
    # Only letters and digits, so quotes, spaces and line breaks need not match
    letters = [(c.lower(), start) for c, start in spoken if c.isalnum()]
    text = "".join(c for c, _ in letters)
    start = 0.0
    steps: list[BoardStep] = []
    for step in board.steps:
        cue = "".join(c for c in step.cue.lower() if c.isalnum())
        found = text.find(cue)
        if cue and found >= 0:
            start = letters[found][1]
        steps.append(step.model_copy(update={"start": start}))
    steps.sort(key=lambda step: step.start)
    return Board(sections=board.sections, steps=steps, captions=_captions(spoken))


def _captions(spoken: list[SpokenCharacter]) -> list[list[SpokenWord]]:
    text = "".join(c for c, _ in spoken)
    sentences = re.finditer(r"\S.*?(?:[.!?](?=\s)|\n\n|$)", text, re.DOTALL)
    return [
        [
            SpokenWord(start=spoken[sentence.start() + word.start()][1], text=word[0])
            for word in re.finditer(r"\S+", sentence[0])
        ]
        for sentence in sentences
    ]
