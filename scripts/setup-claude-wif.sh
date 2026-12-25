#!/usr/bin/env bash
# One-time (idempotent) Azure side of signing the backend in to the Claude API
# with its managed identity, so no Anthropic API key exists (Workload Identity
# Federation).
#
# Creates (or reuses) the Entra app registration `podcasts-claude-api`, which
# only names the audience of the identity's tokens: it has no secret and no
# permissions. Then prints the values to enter in the Claude Console
# (deployment/infra.md, "Sign-in to the Claude API"). They are identifiers, not
# credentials.
#
# Auth is the live `az login` session.
#
# Usage: ./scripts/setup-claude-wif.sh
set -euo pipefail

RG=rg-chatbot
APP_NAME=podcasts-claude-api
IDENTITY=id-podcasts-acrpull

APP_ID=$(az ad app list --display-name "$APP_NAME" --query "[0].appId" -o tsv)
if [ -z "$APP_ID" ]; then
  APP_ID=$(az ad app create --display-name "$APP_NAME" \
    --sign-in-audience AzureADMyOrg --query appId -o tsv)
fi
az ad app update --id "$APP_ID" \
  --identifier-uris "api://$APP_ID" \
  --set api.requestedAccessTokenVersion=2 --output none
if [ -z "$(az ad sp list --filter "appId eq '$APP_ID'" --query "[0].id" -o tsv)" ]; then
  az ad sp create --id "$APP_ID" --output none
fi

TENANT_ID=$(az account show --query tenantId -o tsv)
IDENTITY_OID=$(az identity show -n "$IDENTITY" -g "$RG" --query principalId -o tsv)

echo "Issuer URL:  https://login.microsoftonline.com/$TENANT_ID/v2.0"
echo "Audience:    $APP_ID"
echo "Claim oid:   $IDENTITY_OID"
echo "Claim tid:   $TENANT_ID"
