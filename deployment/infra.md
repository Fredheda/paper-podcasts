# Infrastructure

Infrastructure is defined in `infra/main.bicep` and deployed with `infra/deploy.sh [tag]`. Use it to provision the environment for the first time and for any change to infrastructure, secrets or the API keys.

## What exists

- Two consumption-plan container apps, `ca-podcasts-agent` and `ca-podcasts-web`, in `rg-chatbot` / `cae-podcasts` (westeurope).
- Images in ACR `acrchatbotfredheda.azurecr.io`, shared with `copilot-kit-exp` and `Portfolio`. Images are built by the Deploy workflow with `scripts/build-push.sh` (`az acr build`), with no stored registry credentials. `infra/deploy.sh` defaults its image tag to local `HEAD`: pass the deployed SHA (`./infra/deploy.sh <deployed-sha>`), or the apps roll to that commit's images.
- A user-assigned managed identity, `id-podcasts-acrpull`, with AcrPull and Storage Blob Data Contributor (the latter scoped to the `paper-podcasts` blob container). The apps use it to pull images and reach storage, and the backend uses it to sign in to the Claude API.
- The backend runs with `STORAGE_BACKEND=azure`. It reuses the storage account `fhstorageportfolio` and the `PlaygroundDB` database on the `fhdbplayground` SQL server, both shared with `Portfolio`.
- The API keys live only as the `openai-api-key` and `elevenlabs-api-key` Container Apps secrets. The backend does not start without the ElevenLabs key or the Claude sign-in settings below; only images from before paper chat moved to Claude need the OpenAI key. The Deploy workflow changes only the images, so after a change that adds a key or setting, run `./infra/deploy.sh <deployed-sha>` before pressing **Deploy**.
- The default `*.azurecontainerapps.io` URL and the custom domain are both bound to `ca-podcasts-web`. The custom domain uses a free Azure-managed TLS certificate.
- The environment omits `appLogsConfiguration`, so there is no Log Analytics meter.
- Both apps set `minReplicas: 0`. `cooldownPeriod` is not set, so the platform default of 300 seconds applies.

## Sign-in (Easy Auth)

`ca-podcasts-web` is protected by Entra Easy Auth, using the Entra app `podcasts-easyauth` with assignment required. `scripts/setup-easyauth.sh` configures it. It registers redirect URIs for both the custom domain and the default FQDN, and it also resets the client secret (see [expirations.md](expirations.md)).

Only users assigned to the app can sign in. To grant access, see [operations.md](operations.md).

## Sign-in to the Claude API

There is no Anthropic API key. The backend exchanges a token of its managed identity for a short-lived Anthropic token ([Workload Identity Federation](https://platform.claude.com/docs/en/manage-claude/wif-providers/azure)). One-time setup:

1. Run `./scripts/setup-claude-wif.sh`. It creates the Entra app `podcasts-claude-api`, which names the token audience, and prints the values for the next step.
2. As an admin in the Claude Console, open [Workload identity](https://platform.claude.com/keys/workload-identity), select **Connect workload**, then **Microsoft Entra ID**. Enter the printed issuer URL, audience, `oid` and `tid`. Use the scope `workspace:developer`, enable the rule for one workspace only, and make sure the service account is a member of that workspace. The wizard waits 15 minutes for a first sign-in; it is fine to let that lapse.
3. On the **Issuers** tab, raise the issuer's maximum JWT lifetime to 25 hours (`90000` seconds). Managed identity tokens last 24 hours, but 24 hours is refused too (`jwt_lifetime_too_long`), and so is the wizard's 7500 seconds.
4. Put the rule ID (`fdrl_...`) and the organization ID (Console, **Organization** page) in `.env` as `ANTHROPIC_FEDERATION_RULE_ID` and `ANTHROPIC_ORGANIZATION_ID`. They are identifiers, not secrets.
5. Run `./infra/deploy.sh <deployed-sha>`.

A failed exchange returns only "Authentication failed". The reason is in the Console, in the authentication history on the **Workload identity** page.

## Paper chat agent

Paper chat runs on Claude Managed Agents. Two files define it: `agents/paper-chat.md` (model, system prompt and tools) and `environments/paper-chat.yaml`. Create or change them from the repo root with the [`ant` CLI](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart) (2.18.0 or later):

```bash
ant auth login    # pick the workspace that the federation rule above is enabled for
ant auth status   # check the active workspace
ant apply agents/paper-chat.md environments/paper-chat.yaml   # shows the plan, then asks
```

The backend can use only an agent in its own workspace, so apply from any other workspace leaves chat failing.

Commit the `claude-lock.json` it writes: it holds the two IDs (not secrets), and the backend reads them from the image. After the first run, press **Deploy** to turn chat on. A later change to a file needs only `ant apply`: new conversations use the new version. A change to the tools also needs the backend that runs them: deploy that first, then `ant apply`. Before a rollback to a backend without the tools, apply the matching older `agents/paper-chat.md`, or chat fails when the agent uses one.

Anthropic keeps each conversation (questions, answers and the paper text it read) until its session is deleted. Read or delete sessions in the Claude Console under **Managed Agents**, **Sessions**.

## Design

The full design is in the workspace-level spec `docs/paper-podcasts/specs/2026-08-15-paper-podcasts-deployment.md` and plan `docs/paper-podcasts/plans/2026-08-15-paper-podcasts-deployment.md`.
