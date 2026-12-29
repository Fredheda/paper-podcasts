from src.models.board import Board
from src.services.whiteboard import time_board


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
