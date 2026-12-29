from src.models.board import Board
from src.services.whiteboard import time_board


def test_steps_start_when_their_cue_is_spoken():
    text = "Findings\n\nThe cat sat. It\u2019s the cat, p < 0.05."
    cues = ["the cat", "it's the CAT", "never said"]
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
    assert [step.start for step in timed.steps] == [text.index("The"), second, second]
    assert [(c.start, c.text) for c in timed.captions][1:] == [
        (text.index("The"), "The cat sat."),
        (second, "It\u2019s the cat, p < 0.05."),
    ]
