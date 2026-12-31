# Development

How to run Paper Podcasts locally, run the checks, and make a change.

## Prerequisites

- Python 3.13 (pinned by `.python-version`), managed with Poetry (`pyproject.toml` and `poetry.lock`). There is no `requirements.txt`.
- Node 24 (what `frontend/Dockerfile` and CI use)
- An Anthropic sign-in (summaries and chat): install the [`ant` CLI](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart) and run `ant auth login`. No API key is needed; an `ANTHROPIC_API_KEY` would take priority, so leave it unset. Sign in to the workspace that holds the agents in `claude-lock.json`: see [infra.md](../deployment/infra.md#agents).
- An ElevenLabs API key (audio). The account needs a paid plan: the free tier cannot use voice library voices through the API.

## Environment variables

Create a `.env` file in the repo root. Only `ELEVENLABS_API_KEY` is required locally.

```bash
ELEVENLABS_API_KEY=your_key
```

Optional settings, all read by the backend:

| Variable | Default | Purpose |
|---|---|---|
| `STORAGE_BACKEND` | `local` | `local` (filesystem and SQLite, no Azure setup) or `azure` (Blob Storage and Azure SQL). |
| `AZURE_STORAGE_ACCOUNT`, `AZURE_SQL_SERVER`, `AZURE_SQL_DATABASE` | none | Required when `STORAGE_BACKEND=azure`. |
| `AZURE_CLIENT_ID` | none | Leave unset. Only the container in Azure has it, and it then refuses requests without a sign-in. |
| `RATE_LIMIT_PER_MINUTE` | `120` | Limit on each person's non-health requests. |

The frontend reads no environment variables. Never put backend secrets in one: Vite would publish it in the bundle.

## Install

```bash
poetry install --with backend,dev   # `dev` brings in honcho and pytest
cd frontend && npm install
```

## Run

```bash
poetry run honcho start   # backend and frontend together, via the repo-root Procfile
```

The backend listens on http://127.0.0.1:8000 and the frontend on http://localhost:5173. Use `localhost`, not `127.0.0.1`: the Vite dev config binds to the hostname. Ctrl+C once stops both.

To run them separately, from the repo root:

```bash
poetry run uvicorn backend.app.main:app --reload --port 8000
cd frontend && npm run dev
```

There is no CORS middleware, because the browser never talks to the backend directly. In production the web container proxies `/api/*` to the backend (`frontend/server.js`). In local development the `server.proxy` setting in `frontend/vite.config.ts` does the same.

## Scripted backend (no keys, no network)

```bash
poetry run python -m tests.e2e_backend.launcher   # 127.0.0.1:8100
```

Runs the real routes, queue, pipeline and local storage in a temp directory. Only arXiv search and download, the Claude summary and chat agents, and ElevenLabs text-to-speech are scripted (`tests/e2e_backend/fakes.py`). Test-only routes: `POST /__reset`, `GET /__chat_requests`, `POST /__gate/release`; only the launcher adds them. Point `server.js` at it with `BACKEND_URL=http://127.0.0.1:8100`. The browser suite starts it itself.

## Browser tests

```bash
cd frontend && npm run e2e:install   # once: Chromium
cd frontend && npm run e2e           # builds the bundle, starts the backend (:8100) and server.js (:3100), runs the browser tests
```

Playwright (`frontend/playwright.config.ts`) drives the production bundle through `server.js` against the scripted backend. Locators live in `frontend/e2e/selectors.ts`; specs never call `.locator()`. Ports: `E2E_BACKEND_PORT`, `E2E_WEB_PORT`. Both servers bind 127.0.0.1; `server.js` does so by default. After a failure, open `frontend/playwright-report/index.html` (CI uploads it as an artifact). If a server does not start, run `DEBUG=pw:webserver npm run e2e`.

## Backend API

The routes are in `backend/app/routes/`: `/health`, search and the job queue (`/api/search`, `/api/jobs/enqueue`, `/api/jobs/upload`, `/api/jobs`), the library (`/api/library` and its `content`, `audio`, `board` and `listen` sub-routes) and paper chat (`/api/chat/stream`). A failed chat stream ends with an error event that carries a fixed message; the real error is in the server log, redacted.

## Checks

Backend, from the repo root:

```bash
poetry run pytest -v      # offline, local storage backend
poetry run ruff check . && poetry run ruff format --check .
poetry run pyright
```

Frontend, from `frontend/`:

```bash
npm test          # vitest
npm run lint      # eslint
npm run build     # tsc -b && vite build, which is also the type check
```

`./scripts/ci-local.sh` runs all of the above in the order CI does. See [Commands](../AGENTS.md#commands) for the checks that run on draft, ready and documentation-only PRs.

## Security checks

`.github/workflows/security.yml` runs these. `gitleaks`, `workflow-lint` and `bandit` block a PR. `pip-audit` and `npm-audit` are advisory on PRs and fail the weekly run. `codeql` reports to the Security tab. To run the scans locally, from the repo root:

```bash
gitleaks git . --redact
actionlint
pipx run bandit==1.9.4 -r src backend scripts -lll
poetry install --with backend,dev   # pip-audit checks the installed environment; CI checks the exported lock
pipx run pip-audit==2.10.1 --path "$(poetry run python -c 'import sysconfig; print(sysconfig.get_path("purelib"))')" --ignore-vuln PYSEC-2026-2275
(cd frontend && npm audit --audit-level=high)
```

The ignored vulnerability has a review date in [expirations](../deployment/expirations.md).

The checks that `main` requires are listed in `.github/rulesets/main-protect.json`. Rename a required job only together with that file and the ruleset on GitHub: a missing required check blocks every merge. Changing the ruleset needs the owner's yes:

```bash
gh api -X PUT repos/Fredheda/paper-podcasts/rulesets/11380504 --input .github/rulesets/main-protect.json
```

## Dependencies

- **Cooldown:** `frontend/.npmrc` and `poetry.toml` make npm and Poetry resolve only versions that are at least 14 days old, the same window as Dependabot. `npm ci` and `poetry install` are not affected: they install what the lockfiles name.
- **A security fix younger than 14 days** is taken only on the owner's yes for that package and version, with a one-off command and no committed exclusion: `npm install <package>@<version> --min-release-age-exclude=<package>` or `POETRY_SOLVER_MIN_RELEASE_AGE_EXCLUDE=<package> poetry update <package>`.
- **Exact pins:** Poetry and pip are pinned in `.github/workflows/ci.yml`, `.github/workflows/security.yml` and `backend/Dockerfile`; bump every place together. GitHub Actions are pinned by commit with the release as a comment; Dependabot updates them. The `pip-audit` job also pins `poetry-plugin-export` and `pip-audit` exactly in `.github/workflows/security.yml`.
- **npm** is pinned to 12.2.2 in every stage of `frontend/Dockerfile`, in `ci.yml` and in `security.yml`. Dependabot does not track it; bump every place together.
- **Docker images** (both `FROM` stages of each Dockerfile, and the two `docker run` images in `security.yml`) carry `@sha256:<digest>` after the tag; the digest decides what runs. Dependabot updates the `FROM` digests. The two `docker run` images are bumped by hand in `security.yml`: set the new tag, resolve its index digest (`docker buildx imagetools inspect <image>:<tag> --format '{{.Manifest.Digest}}'`, or the registry API), and change both in one edit.
- `tests/test_supply_chain.py` fails the PR when a GitHub Action is not pinned by commit. The other rules are not tested.

## Making a change

1. Edit the right layer: pipeline logic in `src/`, the API in `backend/app/`, the UI in `frontend/src/`.
2. Run the checks above, then `poetry run honcho start` and try the change at http://localhost:5173.
3. Commit and open a pull request. To ship it to Azure, see [deployment](../deployment/README.md).
