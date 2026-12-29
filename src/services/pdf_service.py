"""Extracts text from PDF files."""

from pathlib import Path

from markitdown import MarkItDown


class PdfService:
    def __init__(self) -> None:
        self.converter = MarkItDown()

    def extract(self, pdf_path: Path) -> str:
        """Return the PDF's content as markdown."""
        return self.converter.convert(str(pdf_path)).text_content
