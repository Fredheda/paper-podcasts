"""Paths and environment settings."""

import os
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(REPO_ROOT / ".env")

DATA_DIR = REPO_ROOT / "data"
SUMMARY_PROMPT_FILE = REPO_ROOT / "prompts" / "summarize_paper.txt"

# IDs of the Managed Agents resources, written by `ant apply`.
AGENT_LOCK_FILE = REPO_ROOT / "claude-lock.json"

# "local" (disk and SQLite) or "azure" (Blob Storage and Azure SQL).
STORAGE_BACKEND = os.getenv("STORAGE_BACKEND", "local")

RATE_LIMIT_PER_MINUTE = int(os.getenv("RATE_LIMIT_PER_MINUTE", "120"))
