"""The e2e backend: the real app with scripted fakes and isolated storage."""

import time
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.app import config
from backend.app import state as app_state
from backend.app.main import app as production_app
from src.services.arxiv_service import ArxivService
from tests.e2e_backend.launcher import e2e_backend

TEST_ROUTES = {"/__reset", "/__requests", "/__gate/release"}


def route_paths(app: Any) -> set[str]:
    return {getattr(route, "path", "") for route in app.routes}


def snapshot(root: Path) -> dict[str, tuple[int, int]]:
    if not root.exists():
        return {}
    return {
        str(path): (path.stat().st_mtime_ns, path.stat().st_size)
        for path in root.rglob("*")
        if path.is_file()
    }


def wait_for(check: Any, seconds: float = 60.0) -> None:
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if check():
            return
        time.sleep(0.2)
    raise AssertionError("condition not met in time")


def test_production_app_has_no_test_routes(tmp_path: Path) -> None:
    assert not route_paths(production_app) & TEST_ROUTES
    with e2e_backend(tmp_path) as app:
        assert TEST_ROUTES <= route_paths(app)
        assert not route_paths(production_app) & TEST_ROUTES
    assert not route_paths(production_app) & TEST_ROUTES


def test_refuses_azure_storage_before_patching_anything(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    original = ArxivService.search_by_topic
    monkeypatch.setattr(app_state, "STORAGE_BACKEND", "azure")
    with pytest.raises(RuntimeError, match="STORAGE_BACKEND=local"):
        with e2e_backend(tmp_path):
            pass
    assert ArxivService.search_by_topic is original


def test_pipeline_runs_in_temp_storage_and_reset_leaves_nothing(
    tmp_path: Path,
) -> None:
    real_before = snapshot(config.DATA_DIR)
    real_existed = config.DATA_DIR.exists()
    with e2e_backend(tmp_path) as app, TestClient(app) as client:
        metadata = app_state.state.metadata_service
        blobs = app_state.state.blob_service
        assert Path(metadata.db_path).is_relative_to(tmp_path)  # type: ignore[union-attr]
        assert Path(blobs.root_dir).is_relative_to(tmp_path)  # type: ignore[union-attr]

        found = client.post("/api/search", json={"query": "rag"}).json()["papers"]
        client.post("/api/jobs/enqueue", json={"papers": [found[0]]})
        wait_for(lambda: client.get("/api/jobs").json()["counts"]["completed"] == 1)

        assert client.post("/__reset").json() == {"ok": True}
        assert client.get("/api/jobs").json()["jobs"] == []
        assert client.get("/api/library").json() == []
        assert list((tmp_path / "papers").iterdir()) == []

    assert snapshot(config.DATA_DIR) == real_before
    assert config.DATA_DIR.exists() == real_existed
