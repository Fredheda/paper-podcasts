"""Shared pytest fixtures/config.

Provides dummy API keys so provider constructors (which build API
clients in `__init__`, not at import time) don't need real keys for offline
unit tests.
"""

import os

os.environ.setdefault("ANTHROPIC_API_KEY", "sk-ant-test-dummy-key-not-used")
os.environ.setdefault("OPENAI_API_KEY", "sk-test-dummy-key-not-used")
os.environ.setdefault("ELEVENLABS_API_KEY", "test-dummy-key-not-used")
