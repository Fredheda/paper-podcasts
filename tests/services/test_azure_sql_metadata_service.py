"""Tests for the Azure SQL metadata service."""

from unittest.mock import MagicMock, patch

import pytest

from src.services.azure_sql_metadata_service import AzureSqlMetadataService


@pytest.fixture
def env(monkeypatch):
    monkeypatch.setenv("AZURE_SQL_SERVER", "test-server.database.windows.net")
    monkeypatch.setenv("AZURE_SQL_DATABASE", "PlaygroundDB")
    monkeypatch.delenv("AZURE_CLIENT_ID", raising=False)


def test_connect_retries_on_operational_error_then_succeeds(env, monkeypatch):
    import mssql_python

    monkeypatch.setattr(
        "src.services.azure_sql_metadata_service._CONNECT_RETRY_DELAY_SECONDS", 0
    )
    mock_conn = MagicMock()
    with patch(
        "src.services.azure_sql_metadata_service.mssql_python.connect"
    ) as mock_connect:
        mock_connect.side_effect = [
            mssql_python.OperationalError(
                "Driver Error", "database not currently available"
            ),
            mock_conn,
        ]
        service = AzureSqlMetadataService()

        result = service._connect()

        assert result is mock_conn
        assert mock_connect.call_count == 2
