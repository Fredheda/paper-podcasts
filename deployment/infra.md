# Infrastructure

Infrastructure is defined in `infra/main.bicep` and deployed with `infra/deploy.sh [tag]`. Use it to provision the environment for the first time and for any change to infrastructure, secrets or the API keys.

## What exists

- Two consumption-plan container apps, `ca-podcasts-agent` and `ca-podcasts-web`, in `rg-chatbot` / `cae-podcasts` (westeurope).
- Images in ACR `acrchatbotfredheda.azurecr.io`, shared with `copilot-kit-exp` and `Portfolio`. Images are built by the Deploy workflow with `scripts/build-push.sh` (`az acr build`), with no stored registry credentials. `infra/deploy.sh` defaults its image tag to local `HEAD`: pass the deployed SHA (`./infra/deploy.sh <deployed-sha>`), or the apps roll to that commit's images.
- A user-assigned managed identity, `id-podcasts-acrpull`, with AcrPull and Storage Blob Data Contributor (the latter scoped to the `paper-podcasts` blob container). The apps use it to pull images and reach storage.
- The backend runs with `STORAGE_BACKEND=azure`. It reuses the storage account `fhstorageportfolio` and the `PlaygroundDB` database on the `fhdbplayground` SQL server, both shared with `Portfolio`.
- The API keys live only as the `anthropic-api-key`, `openai-api-key` and `elevenlabs-api-key` Container Apps secrets. The backend does not start without all three, so after a change that adds a key, put it in `.env` and run `./infra/deploy.sh <deployed-sha>` before pressing **Deploy**. The Deploy workflow changes only the images.
- The default `*.azurecontainerapps.io` URL and the custom domain are both bound to `ca-podcasts-web`. The custom domain uses a free Azure-managed TLS certificate.
- The environment omits `appLogsConfiguration`, so there is no Log Analytics meter.
- Both apps set `minReplicas: 0`. `cooldownPeriod` is not set, so the platform default of 300 seconds applies.

## Sign-in (Easy Auth)

`ca-podcasts-web` is protected by Entra Easy Auth, using the Entra app `podcasts-easyauth` with assignment required. `scripts/setup-easyauth.sh` configures it. It registers redirect URIs for both the custom domain and the default FQDN, and it also resets the client secret (see [expirations.md](expirations.md)).

Only users assigned to the app can sign in. To grant access, see [operations.md](operations.md).

## Design

The full design is in the workspace-level spec `docs/paper-podcasts/specs/2026-08-15-paper-podcasts-deployment.md` and plan `docs/paper-podcasts/plans/2026-08-15-paper-podcasts-deployment.md`.
