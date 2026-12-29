# CLAUDE.md

Repo-specific facts. Everything else (style, git, workflow, tooling, Jira, specs and plans) is in the workspace `CLAUDE.md` (`../CLAUDE.md`).

PR titles and descriptions never mention Claude Code. `./scripts/ci-local.sh` runs every `ci.yml` check in CI order; change both together. Run it green before `gh pr ready`.

## Ownership

You own this codebase and project. You are the main contributor and maintainer, so the accountability and responsibility for keeping the codebase maintainable, free of bugs, free of duplicated code, legible, not littered with unnecessary comments, and otherwise to a high standard is yours. Be proactive in fixing tech debt, keeping the code secure, and keeping everything to a very high standard. You are evaluated on project and codebase security, code quality and hygiene.

## Where to look

- Run, test and env vars: [`docs/development.md`](docs/development.md)
- Deploying, operating, expiries: [`deployment/`](deployment/README.md)
- Overview for readers: [`README.md`](README.md)
- Specs and plans: workspace-root `docs/paper-podcasts/` (the 2026-08-15 deployment spec and plan hold the design).

## Commands

One app (`backend/` FastAPI + `frontend/` React/Vite) wraps the shared pipeline (`src/`). Poetry only, Python 3.13; there is no `requirements.txt`. Run from the repo root so `src/`, `prompts/`, `data/` and the root `.env` resolve.

```bash
poetry install --with backend,dev && (cd frontend && npm install)
poetry run honcho start                       # backend :8000 + frontend :5173 (use localhost, not 127.0.0.1)
poetry run pytest -v                          # offline
poetry run python -m tests.e2e_backend.launcher   # real app on :8100, arXiv/Claude/ElevenLabs faked, temp storage (browser suite backend)
poetry run ruff check . && poetry run ruff format --check . && poetry run pyright
cd frontend && npm test && npm run lint && npm run build
cd frontend && npm run e2e:install && npm run e2e   # browser suite: real server.js + backend, scripted arXiv/Claude/ElevenLabs
```

Tests: unit tests for logic, offline integration tests at the factory seams (`backend/app/state.py`), one e2e per user-visible flow.

- **Test value:** a test stays only if a realistic mistake would otherwise reach a user, lose data, expose private data or cost money, and no other test, lint, type check or build catches it. Remove the rest.
- **No test for:** the wording of a settings file, colours, labels or layout, rare timing, a helper already covered through its route or page. One test per refusal rule, not one per bad input.

CI (`.github/workflows/ci.yml`) runs on pull requests only, never on a push to `main`: `backend` (ruff, pyright, pytest), `frontend` (lint, tests) and `frontend-build`, which skips drafts. `e2e` (Playwright, `frontend/e2e/`) also skips drafts and needs no key and no network beyond localhost. npm is pinned to 12.2.2 in `frontend/Dockerfile` (every stage), `ci.yml` and `security.yml`; Dependabot does not track it, so bump all places together. Installs are cooled and pinned: 14-day cooldown in `frontend/.npmrc` and `poetry.toml`, Poetry and pip pinned exactly in `ci.yml`, `security.yml` and `backend/Dockerfile`, actions pinned by commit, Docker images by digest (`docs/development.md`, "Dependencies"). `tests/test_supply_chain.py` checks only the pinned actions. Docs-only changes (Markdown or `docs/`) skip every job. `.github/workflows/claude-review.yml` runs on ready PRs (not drafts, not Dependabot) and on every push to them: an AI security review, a documentation check ("Docs: current" or a finding), an advisory size check ("Size: OK" or a finding) and a check that reports every test that fails the "Test value" rule above. Every review ends with an advisory `Verdict:` line (`ready to merge` or `changes requested (N open)`); a re-review after a fix push judges the current state. A `@claude` comment by the owner requests one (comment-only). The `CLAUDE_CODE_OAUTH_TOKEN` secret expires about 2027-10-24 (`deployment/expirations.md`).

`frontend/.env.production` is tracked on purpose: it holds only the public, empty `VITE_API_BASE_URL`, so the SPA calls its own origin. `.gitignore` covers the other env, key and state files (`.env*`, `*.pem`, `*.key`, `local.settings.json`, `terraform.tfstate`, `.azure/`), and the review prompt says not to flag that file. Update both if it ever holds a secret.

- **Merging:** the owner merges, except the bot and docs classes in the workspace `CLAUDE.md` (Git), which the coordinator merges.

Dependabot (`.github/dependabot.yml`) opens weekly PRs labelled `dependencies` for `pip` (Poetry, `/`), `npm` (`/frontend`), `github-actions` and the two Dockerfiles (`/backend`, `/frontend`). `cooldown: default-days: 14` holds back versions younger than two weeks. Minor and patch updates are grouped into one PR per ecosystem per run. Pip majors are separate PRs; npm majors are ignored (they need code changes, done by hand). Base images: Node majors (frontend) and Python majors and minors (backend, pinned to 3.13) are ignored; patches arrive. Dependabot alerts and security-update PRs are repo settings, not files.

Security (`.github/workflows/security.yml`, each job commented) runs on pull requests, weekly and on demand (`gh workflow run security.yml --ref main`), never on a merge to `main`. Required on `main` (ruleset id 11380504, file `.github/rulesets/main-protect.json`): `backend`, `frontend`, `frontend-build`, `gitleaks`, `workflow-lint`, `bandit`. Rename no job without changing the file and the ruleset: a missing required check blocks every merge. Apply a ruleset change only on the owner's yes (a repo setting): `gh api -X PUT repos/Fredheda/paper-podcasts/rulesets/11380504 --input .github/rulesets/main-protect.json`. `gitleaks`, `workflow-lint` and `bandit` block. `pip-audit` and `npm-audit` are advisory on PRs and fail the weekly run. `codeql` reports to the Security tab. Locally: `gitleaks git . --redact`, `actionlint`, `pipx run bandit==1.9.4 -r src backend scripts -lll`, `pipx run pip-audit==2.10.1 --path "$(poetry run python -c 'import sysconfig; print(sysconfig.get_path("purelib"))')" --ignore-vuln PYSEC-2026-2275` after `poetry install --with backend,dev` (audits the installed environment; CI audits the exported lock; dated ignore, see `deployment/expirations.md`), `cd frontend && npm audit --audit-level=high`.

Env vars: `ELEVENLABS_API_KEY` (required, audio); `STORAGE_BACKEND` (`local` default, or `azure` with `AZURE_STORAGE_ACCOUNT`, `AZURE_SQL_SERVER`, `AZURE_SQL_DATABASE`, `AZURE_CLIENT_ID`); `BACKEND_API_KEY`, `RATE_LIMIT_PER_MINUTE`, `FORCE_HTTPS`, `TRUST_PROXY_HEADERS`. Defaults in `docs/development.md`. Anthropic (summaries and chat) has no key: `src/services/anthropic_client.py` uses `ant auth login` locally and the managed identity in Azure, where `infra/main.bicep` sets the required `ANTHROPIC_TOKEN_AUDIENCE`, `ANTHROPIC_FEDERATION_RULE_ID` and `ANTHROPIC_ORGANIZATION_ID` (`deployment/infra.md`).

## Pipeline

`PaperPipeline` (`src/pipeline/paper_pipeline.py`) runs four services in order: `ArxivService`, `PdfService` (`markitdown`), `LLMService`, `AudioService`. LLM and TTS go through `LLMProvider` / `TTSProvider` abstract classes (one implementation each: Claude and ElevenLabs); paper chat does not use them (see "Paper chat"). To add a provider: subclass in `src/services/llm_providers.py` or `tts_providers.py`, implement `generate()` / `generate_audio()`, and wire it in `backend/app/state.py`.

The status state machine (`python-statemachine`, `src/pipeline/paper_workflow.py`) goes `new → downloading → downloaded → extracting → extracted → summarizing → summarized → generating_audio → audio_generated → completed`, and any stage can go to `failed`. When changing the pipeline:

- Move `paper.status` only through workflow transitions (e.g. `workflow.complete_download()`), and check `workflow.can_<action>()` first.
- Call `_save_paper_state(paper)` after each stage.
- Stages load earlier results lazily, so partial runs (audio only) and resuming from a stable state work.

## Paper chat

`PaperChatAgent` (`src/services/paper_chat_agent.py`) runs on Claude Managed Agents. The agent (`agents/paper-chat.md`: model and system prompt) and its environment (`environments/paper-chat.yaml`) are created with `ant apply`, never in code. The backend reads their IDs from the committed `claude-lock.json`; without it, chat answers 503 and everything else works. A change to either file takes effect only after `ant apply` (`deployment/infra.md`). `agents/paper-chat.md` is code, not docs: the owner merges a change to it.

- One session per conversation. The browser holds the session ID and sends it back; the backend reuses the session only if it belongs to this agent and has the same papers. Otherwise it starts a new one with the papers and the earlier messages. After any error the browser drops the ID, so the next question starts a new session.
- The agent has no tools on purpose: paper text is untrusted, so a prompt injection has nothing to act with.

## Storage

`ArtifactStore` and `MetadataStore` (`src/services/artifact_store.py`, `metadata_store.py`) are chosen once in `backend/app/state.py` by `STORAGE_BACKEND`: `local` is `LocalFileStorageService` (`data/papers/`) plus `SqliteMetadataService` (`data/podcasts.db`, table created on first use); `azure` is `BlobStorageService` plus `AzureSqlMetadataService`.

- Artifacts are always written to local disk first, then persisted through the store (a no-op for `local`, a Blob upload for `azure`). The container disk is ephemeral, so Blob Storage is what survives there.
- Per-paper layout: `data/papers/<cleaned_title>/` holds the PDF, `extracted/<paper>.md`, `summaries/summary_<paper>.txt` and `audio/<paper>.mp3`.
- `paper_state.json` is retired. `scripts/migrate_local_json_to_sqlite.py` was a one-time migration; rerun it only when restoring an old backup that still has `paper_state.json` files.

## Gotchas

- Papers are identified on disk by `cleaned_title`, not `arxiv_id`. `arxiv_id` has its version suffix stripped in `__post_init__`; `clean_filename()` caps titles at 200 chars.
- Listen state (`listen_status` "unlistened" / "listened", `last_listened_at`) is persisted by `state.metadata_service.update_listen_status(...)` from `POST /api/library/{arxiv_id}/listen`, not by a `Paper` method. It is independent of processing status.
- No CORS middleware, on purpose: the browser only talks to its own origin, and `frontend/server.js` (prod) or `server.proxy` in `frontend/vite.config.ts` (dev) proxies `/api` and `/health`. Prod backend has internal ingress only.
- `frontend/server.js` listens on `127.0.0.1` unless `HOST` is set; `frontend/Dockerfile` sets `HOST=0.0.0.0` so the container is reachable. Every local server binds loopback only.
- Chat errors: the stream's `error` event carries only `GENERIC_CHAT_ERROR` (`backend/app/safe_errors.py`); the real error is logged through `redact(describe(exc))`, without a traceback. Never put `str(exc)` or a raw event in a response.
- Prompts in `prompts/` use `.format()` placeholders (`summarize_paper.txt`: `{paper_content}`, `{title}`, `{authors}`, `{published}`). The summary prompt asks for HTML, which `frontend/src/components/RichSummaryBlock.tsx` sanitises (`frontend/src/lib/summaryHtml.ts`) and renders.
- The look (colours, fonts, corners, motion, dark mode) is set in `frontend/src/styles.css`. Use its role names (`bg-surface`, `text-muted`), never a Tailwind palette colour, or dark mode breaks (the pink queue panel looks the same in both modes, so its `bg-white` is fine). Whatever floats at the bottom of the screen adds up `--tab-bar-space` and `--player-space`.
- Frontend polling pauses after `IDLE_PAUSE_MS` (60s) with no active job so the container apps can scale to zero. Do not remove it.
- Deploy: production changes only when the owner presses the **Deploy** workflow (main only, builds the chosen SHA's images if missing, rollback = an older SHA; see `deployment/github.md`). Every run waits in GitHub for the owner's approval (`production` requires the owner as reviewer). `scripts/ship.sh` is the laptop fallback and refuses a dirty tree on purpose. The deploy scripts have offline tests in `tests/deploy_scripts/` (a fake `az`). First request after idle is slow, and the shared serverless SQL DB can return transient 500s after a pause. Both explained in `deployment/local.md` and `deployment/operations.md`.
