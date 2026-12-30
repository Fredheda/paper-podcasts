"""The voice and the language a paper is presented in.

`frontend/src/lib/narration.ts` offers the same voices and languages.
"""

from dataclasses import dataclass
from enum import StrEnum


class Voice(StrEnum):
    """ElevenLabs voice IDs. All are "Infinity" voices, which are never withdrawn."""

    ELARA = "WQP7cQUF5aAS6Axh5yaa"
    TALIA = "OZ0L6eISlOejga3XjDFt"
    FLORENCE = "22N9cF8z0o7y23njdyaY"
    ELDRIN = "6WwXjDDEMyNmFG95zycZ"
    LAWRENCE = "ktkP7Nsj67dw2zcplQYt"
    SAWYER = "8dEUmyPMdDdK91vboYih"


class Language(StrEnum):
    """ISO 639-1 codes. The whiteboard needs spaces between words and a font with the letters."""

    ENGLISH = "en"
    GERMAN = "de"
    FRENCH = "fr"
    SPANISH = "es"
    ITALIAN = "it"
    PORTUGUESE = "pt"
    DUTCH = "nl"
    POLISH = "pl"


@dataclass(frozen=True)
class Narration:
    voice: Voice
    language: Language
