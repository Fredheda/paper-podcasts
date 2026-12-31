"""State machine for paper processing: only valid status changes are possible."""

from typing import TYPE_CHECKING

from statemachine import State, StateMachine


class PaperWorkflow(StateMachine):
    """Moves a paper's `status` through download, extract, summarize and audio."""

    new = State(initial=True, value="new")
    downloading = State(value="downloading")
    downloaded = State(value="downloaded")
    extracting = State(value="extracting")
    extracted = State(value="extracted")
    summarizing = State(value="summarizing")
    summarized = State(value="summarized")
    generating_audio = State(value="generating_audio")
    audio_generated = State(value="audio_generated")
    completed = State(value="completed")
    failed = State(final=True, value="failed")

    if TYPE_CHECKING:
        # Type checkers read a transition as a decorator that wants a
        # callback, but at runtime it is a plain method on the machine.
        # These stubs give them the real call signatures.
        def start_download(self) -> None: ...
        def complete_download(self) -> None: ...
        def start_extract(self) -> None: ...
        def complete_extract(self) -> None: ...
        def start_summarize(self) -> None: ...
        def complete_summarize(self) -> None: ...
        def start_audio_generation(self) -> None: ...
        def complete_audio_generation(self) -> None: ...
        def finalize(self) -> None: ...
        def mark_failed(self) -> None: ...
    else:
        start_download = new.to(downloading)
        complete_download = downloading.to(downloaded)
        start_extract = downloaded.to(extracting)
        complete_extract = extracting.to(extracted)
        start_summarize = extracted.to(summarizing)
        complete_summarize = summarizing.to(summarized)
        start_audio_generation = summarized.to(generating_audio)
        complete_audio_generation = generating_audio.to(audio_generated)
        finalize = audio_generated.to(completed)
        mark_failed = failed.from_(
            new,
            downloading,
            downloaded,
            extracting,
            extracted,
            summarizing,
            summarized,
            generating_audio,
            audio_generated,
            completed,  # The final metadata write can still fail.
        )
