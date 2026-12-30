"""Extracts text from PDF files."""

import re
from pathlib import Path

from markitdown import MarkItDown, MarkItDownException

# A scan can still have a stamp or an added cover sheet as text.
MIN_LETTERS = 400


class UnreadablePdfError(Exception):
    """The PDF is a scan, damaged or locked with a password."""


class PdfService:
    def __init__(self) -> None:
        self.converter = MarkItDown()

    def extract(self, pdf_path: Path) -> str:
        """Return the PDF's content as markdown.

        Raises UnreadablePdfError if there is too little text to summarize.
        """
        try:
            text = self.converter.convert(str(pdf_path)).text_content
        except MarkItDownException as e:
            raise UnreadablePdfError from e
        # "(cid:12)" stands for a character that the PDF's font does not name.
        if sum(map(str.isalpha, re.sub(r"\(cid:\d+\)", "", text))) < MIN_LETTERS:
            raise UnreadablePdfError
        return text
