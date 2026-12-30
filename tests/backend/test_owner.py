import pytest
from fastapi.testclient import TestClient

from backend.app import owner
from backend.app.main import app


def test_in_azure_a_request_without_a_sign_in_is_refused(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(owner, "IN_AZURE", True)
    # Not as a context manager: that would start the real services.
    assert TestClient(app).get("/api/library").status_code == 401
