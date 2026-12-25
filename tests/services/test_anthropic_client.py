"""The production sign-in: a managed identity token exchanged for an Anthropic one."""

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from types import SimpleNamespace
from typing import Any

import pytest

from src.services import anthropic_client


def test_azure_exchanges_the_managed_identity_token_and_ignores_an_api_key(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    exchanges: list[dict[str, Any]] = []

    class TokenEndpoint(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            size = int(self.headers["Content-Length"])
            exchanges.append(json.loads(self.rfile.read(size)))
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b'{"access_token": "short-lived", "expires_in": 600}')

    class FakeManagedIdentity:
        def __init__(self, client_id: str) -> None:
            self.client_id = client_id

        def get_token(self, scope: str) -> SimpleNamespace:
            return SimpleNamespace(token=f"{self.client_id} for {scope}")

    server = HTTPServer(("127.0.0.1", 0), TokenEndpoint)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setattr(
        anthropic_client, "ManagedIdentityCredential", FakeManagedIdentity
    )
    for name, value in {
        "ANTHROPIC_BASE_URL": f"http://127.0.0.1:{server.server_port}",
        "ANTHROPIC_API_KEY": "leftover-key",
        "ANTHROPIC_TOKEN_AUDIENCE": "api://audience",
        "ANTHROPIC_FEDERATION_RULE_ID": "fdrl_test",
        "ANTHROPIC_ORGANIZATION_ID": "org-test",
        "AZURE_CLIENT_ID": "identity",
        "NO_PROXY": "127.0.0.1",
    }.items():
        monkeypatch.setenv(name, value)

    try:
        client = anthropic_client.build_anthropic_client()
        assert client.credentials is not None
        token = client.credentials()
    finally:
        server.shutdown()
        server.server_close()

    assert client.api_key is None
    assert token.token == "short-lived"
    (exchange,) = exchanges
    assert exchange["assertion"] == "identity for api://audience/.default"
    assert exchange["federation_rule_id"] == "fdrl_test"
    assert exchange["organization_id"] == "org-test"
