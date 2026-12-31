import json

from src.models.board import Board
from src.services.whiteboard import (
    AnswerReader,
    DrawingStarted,
    parse_board,
    time_board,
)


def test_steps_start_when_their_cue_is_spoken():
    text = "Findings\n\nThe cat sat. It\u2019s a cat, p < 0.05. So the cat sat."
    cues = ["it's a CAT", "never said", "?!", "the cat"]
    board = Board.model_validate(
        {
            "sections": ["1. Cats"],
            "steps": [
                {"section": 0, "cue": cue, "shape": "text", "x": 1, "y": 1, "text": "A"}
                for cue in cues
            ],
        }
    )

    timed = time_board(board, [(c, float(i)) for i, c in enumerate(text)])

    second = float(text.index("It"))
    assert [step.start for step in timed.steps] == [
        text.index("The"),
        second,
        second,
        second,
    ]
    assert [" ".join(word.text for word in words) for words in timed.captions] == [
        "Findings",
        "The cat sat.",
        "It\u2019s a cat, p < 0.05.",
        "So the cat sat.",
    ]
    assert timed.captions[2][1].start == text.index("a cat, p")


def test_figure_with_missing_values_is_left_out():
    area = {"section": 0, "cue": "a", "x": 0, "y": 0, "width": 200, "height": 200}
    grid = {"shape": "heatmap", "rows": ["a", "b"], "columns": ["a", "b"]}
    bars = {"shape": "chart", "kind": "bars", "labels": ["a", "b"]}
    board = parse_board(
        json.dumps(
            {
                "sections": ["1. Cats"],
                "steps": [
                    area | grid | {"values": [[1, 0], [1]]},
                    area | bars | {"values": [1]},
                    area | bars | {"values": [1, 2]},
                ],
            }
        )
    )

    assert board
    assert [step.shape for step in board.steps] == ["chart"]


def test_an_answer_keeps_its_text_and_gets_its_drawing():
    drawing = """<board>Cats
{"shape": "text", "x": 1, "y": 1, "text": "A"}
{not json}
{"shape": "text", "x": 1, "y": 1}
{"shape": "ellipse", "x": 9, "y": 9, "rx": 5, "ry": 5}</board>"""
    reader = AnswerReader()

    # One character at a time splits every tag and every line.
    parts = [
        part
        for c in f"If a <b, {drawing} then. <board>Dogs\n\nNo end tag."
        for part in reader.read(c)
    ]

    assert "".join(part for part in parts if isinstance(part, str)) == (
        "If a <b,  then. No end tag."
    )
    title, *shapes, other_title = [part for part in parts if not isinstance(part, str)]
    assert [title, other_title] == [DrawingStarted("Cats"), DrawingStarted("Dogs")]
    assert [getattr(shape, "shape", None) for shape in shapes] == ["text", "ellipse"]
