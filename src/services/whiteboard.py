"""Reads the whiteboard the summary agent wrote and times it to the audio."""

import json
import logging
import re
from typing import Any

from pydantic import TypeAdapter, ValidationError

from ..models.board import Board, BoardStep, SpokenWord
from .speech_service import SpokenCharacter

logger = logging.getLogger(__name__)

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


def time_board(board: Board, spoken: list[SpokenCharacter]) -> Board:
    """Start each step when its cue is spoken, and add the spoken sentences.

    A step whose cue is not in the text starts with the step before it.
    """
    # Only letters and digits, so quotes, spaces and line breaks need not match
    # (in lower case, some letters become two characters)
    letters = [
        (letter, start)
        for c, start in spoken
        for letter in c.lower()
        if letter.isalnum()
    ]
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
