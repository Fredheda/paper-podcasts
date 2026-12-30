"""Run the real backend app with scripted fakes, for the browser suite.

`python -m tests.e2e_backend.launcher` serves it on 127.0.0.1:$E2E_BACKEND_PORT
(default 8100) with storage in a temp directory.
"""

import os
import shutil
import sqlite3
import tempfile
import time
from pathlib import Path
from typing import Any

import uvicorn
from fastapi import FastAPI

# Before the first backend import, which reads the environment. These win over
# the developer's `.env`, so no test can reach a real service or Azure storage.
os.environ["ANTHROPIC_API_KEY"] = "e2e-not-a-key"
os.environ["ELEVENLABS_API_KEY"] = "e2e-not-a-key"
os.environ["STORAGE_BACKEND"] = "local"
os.environ["RATE_LIMIT_PER_MINUTE"] = "100000"

from backend.app import state as state_module  # noqa: E402
from backend.app.main import app  # noqa: E402

from .fakes import chat_requests, gate, install_fakes  # noqa: E402


def _add_test_routes(app: FastAPI, data_dir: Path) -> None:
    @app.post("/__reset")
    def reset() -> dict[str, bool]:
        """Forget every paper, job and chat request."""
        # Let held work finish first: a job that outlives the reset would write
        # its paper into the fresh storage.
        gate.set()
        processing = state_module.state.processing
        while any(
            job.is_active or job.stage == "queued"
            for job in list(processing._jobs.values())
        ):
            time.sleep(0.05)
        processing._jobs.clear()
        shutil.rmtree(data_dir / "papers", ignore_errors=True)
        with sqlite3.connect(data_dir / "podcasts.db") as connection:
            connection.execute("DELETE FROM papers")
        connection.close()
        chat_requests.clear()
        gate.clear()
        return {"ok": True}

    @app.get("/__chat_requests")
    def get_chat_requests() -> list[dict[str, Any]]:
        """What the chat agent was asked since the last reset."""
        return chat_requests

    @app.post("/__gate/release")
    def release_gate() -> dict[str, bool]:
        """Let a held chat stream or HOLD summary continue."""
        gate.set()
        return {"ok": True}


if __name__ == "__main__":
    port = int(os.environ.get("E2E_BACKEND_PORT", "8100"))
    install_fakes()
    with tempfile.TemporaryDirectory(prefix="pp-e2e-") as tmp:
        state_module.DATA_DIR = Path(tmp)
        _add_test_routes(app, Path(tmp))
        uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")
