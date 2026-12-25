# Infrastructure

Infrastructure is defined in `infra/main.bicep` and deployed with `infra/deploy.sh [tag]`. Use it to provision the environment for the first time and for any change to infrastructure, secrets or the API keys.

## What exists

- Two consumption-plan container apps, `ca-podcasts-agent` and `ca-podcasts-web`, in `rg-chatbot` / `cae-podcasts` (westeurope).
- Images in ACR `acrchatbotfredheda.azurecr.io`, shared with `copilot-kit-exp` and `Portfolio`. Images are built by the Deploy workflow with `scripts/build-push.sh` (`az acr build`), with no stored registry credentials. `infra/deploy.sh` defaults its image tag to local `HEAD`: pass the deployed SHA (`./infra/deploy.sh <deployed-sha>`), or the apps roll to that commit's images.
- A user-assigned managed identity, `id-podcasts-acrpull`, with AcrPull and Storage Blob Data Contributor (the latter scoped to the `paper-podcasts` blob container). The apps use it to pull images and reach storage.
- The backend runs with `STORAGE_BACKEND=azure`. It reuses the storage account `fhstorageportfolio` and the `PlaygroundDB` database on the `fhdbplayground` SQL server, both shared with `Portfolio`.
- The Anthropic and OpenAI keys live only as the `anthropic-api-key` and `openai-api-key` Container Apps secrets. The backend refuses to start without both, so after a change that adds a key, put it in `.env` and run `./infra/deploy.sh <deployed-sha>` before pressing **Deploy**. The Deploy workflow changes only the images.
- The default `*.azurecontainerapps.io` URL and the custom domain are both bound to `ca-podcasts-web`. The custom domain uses a free Azure-managed TLS certificate.
- The environment omits `appLogsConfiguration`, so there is no Log Analytics meter.
- Both apps set `minReplicas: 0`. `cooldownPeriod` is not set, so the platform default of 300 seconds applies.

## Sign-in (Easy Auth)

`ca-podcasts-web` is protected by Entra Easy Auth, using the Entra app `podcasts-easyauth` with assignment required. `scripts/setup-easyauth.sh` configures it. It registers redirect URIs for both the custom domain and the default FQDN, and it also resets the client secret (see [expirations.md](expirations.md)).

Only users assigned to the app can sign in. To grant access, see [operations.md](operations.md).

## Design

The full design is in the workspace-level spec `docs/paper-podcasts/specs/2026-08-15-paper-podcasts-deployment.md` and plan `docs/paper-podcasts/plans/2026-08-15-paper-podcasts-deployment.md`.

## Paper chat agent

Paper chat runs on Claude Managed Agents. Two files define it: `agents/paper-chat.md` (model and system prompt) and `environments/paper-chat.yaml`. Create or change them from the repo root with the [`ant` CLI](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart) (2.18.0 or later), signed in to the workspace that `ANTHROPIC_API_KEY` belongs to:

```bash
ant auth login   # or set ANTHROPIC_API_KEY
ant apply agents/paper-chat.md environments/paper-chat.yaml   # shows the plan, then asks
```

Commit the `claude-lock.json` it writes: it holds the two IDs (not secrets), and the backend reads them from the image. After the first run, press **Deploy** to turn chat on. A later change to a file needs only `ant apply`: new conversations use the new version.

Anthropic keeps each conversation (questions, answers and the attached paper text) until its session is deleted. Read or delete sessions in the Claude Console under **Managed Agents**, **Sessions**.
