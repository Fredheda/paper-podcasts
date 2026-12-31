"""Relative keys shared by the local filesystem and blob storage."""

from dataclasses import dataclass


@dataclass(frozen=True)
class PaperArtifacts:
    owner: str
    name: str  # The stored cleaned_title, including for older title-based folders

    @property
    def folder(self) -> str:
        return f"{self.owner}/{self.name}"

    @property
    def pdf(self) -> str:
        return f"{self.folder}/{self.name}.pdf"

    @property
    def extract(self) -> str:
        return f"{self.folder}/extracted/{self.name}.md"

    @property
    def summary(self) -> str:
        return f"{self.folder}/summaries/summary_{self.name}.txt"

    @property
    def audio(self) -> str:
        return f"{self.folder}/audio/{self.name}.mp3"

    @property
    def board(self) -> str:
        return f"{self.folder}/board/{self.name}.json"
