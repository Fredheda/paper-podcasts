"""The "azure" ArtifactStore: Azure Blob Storage."""

from pathlib import Path

from azure.identity import DefaultAzureCredential
from azure.storage.blob import BlobServiceClient

from .artifact_store import ArtifactStore


class BlobStorageService(ArtifactStore):
    """Signs in with `az login` locally and the managed identity in Azure."""

    def __init__(self, account_name: str) -> None:
        client = BlobServiceClient(
            account_url=f"https://{account_name}.blob.core.windows.net",
            credential=DefaultAzureCredential(),
        )
        self._container = client.get_container_client("paper-podcasts")

    def upload_file(self, path: str, local_path: Path) -> None:
        with open(local_path, "rb") as f:
            self._container.upload_blob(name=path, data=f, overwrite=True)

    def download(self, path: str) -> bytes:
        return self._container.download_blob(path).readall()

    def exists(self, path: str) -> bool:
        return self._container.get_blob_client(path).exists()
