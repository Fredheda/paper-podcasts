"""Build the shared Anthropic client without an API key."""

import os

from anthropic import Anthropic
from anthropic.lib.credentials import WorkloadIdentityCredentials
from azure.identity import ManagedIdentityCredential


def build_anthropic_client() -> Anthropic:
    """
    Sign in to Anthropic the way this environment supports.

    In Azure, `ANTHROPIC_TOKEN_AUDIENCE` is set (infra/main.bicep) and the app's
    managed identity is exchanged for short-lived Anthropic tokens. Elsewhere the
    SDK finds its own credentials, normally the `ant auth login` sign-in.

    Raises:
        RuntimeError: If no credentials are found
    """
    audience = os.getenv("ANTHROPIC_TOKEN_AUDIENCE")
    if audience:
        identity = ManagedIdentityCredential(client_id=os.environ["AZURE_CLIENT_ID"])
        return Anthropic(
            credentials=WorkloadIdentityCredentials(
                identity_token_provider=lambda: (
                    identity.get_token(f"{audience}/.default").token
                ),
                federation_rule_id=os.environ["ANTHROPIC_FEDERATION_RULE_ID"],
                organization_id=os.environ["ANTHROPIC_ORGANIZATION_ID"],
            )
        )

    client = Anthropic()
    if not (client.api_key or client.auth_token or client.credentials):
        raise RuntimeError("Not signed in to Anthropic. Run `ant auth login`.")
    return client
