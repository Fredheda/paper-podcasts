# AGENTS.md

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

One app (`backend/` FastAPI + `frontend/` React/Vite) wraps the shared pipeline (`src/`). Poetry only, Python 3.13; there is no `requirements.txt`. Run from the repo root so `src/`, `data/` and the root `.env` resolve.

```bash
poetry install --with backend,dev && (cd frontend && npm install)
poetry run honcho start                       # backend :8000 + frontend :5173 (use localhost, not 127.0.0.1)
poetry run pytest -v                          # offline
poetry run python -m tests.e2e_backend.launcher   # real app on :8100, arXiv/Claude/ElevenLabs faked, temp storage (browser suite backend)
poetry run ruff check . && poetry run ruff format --check . && poetry run pyright
cd frontend && npm test && npm run lint && npm run build
cd frontend && npm run e2e:install && npm run e2e   # browser suite: real server.js + backend, scripted arXiv/Claude/ElevenLabs
```

Tests: unit tests for logic, one browser test per user-visible flow. The browser suite is also the integration test of routes, queue, pipeline and local storage.

- **Test value:** a test stays only if a realistic mistake would otherwise reach a user, lose data, expose private data or cost money, and no other test, lint, type check or build catches it. Remove the rest.
- **No test for:** the wording of a settings file, colours, labels or layout, rare timing, a helper already covered through its route or page. One test per refusal rule, not one per bad input.

CI (`.github/workflows/ci.yml`) runs on pull requests only, never on a push to `main`: `backend` (ruff, pyright, pytest), `frontend` (lint, tests) and `frontend-build`, which skips drafts. `e2e` (Playwright, `frontend/e2e/`) also skips drafts and needs no key and no network beyond localhost. npm is pinned to 12.2.2 in `frontend/Dockerfile` (every stage), `ci.yml` and `security.yml`; Dependabot does not track it, so bump all places together. Installs are cooled and pinned: 14-day cooldown in `frontend/.npmrc` and `poetry.toml`, Poetry and pip pinned exactly in `ci.yml`, `security.yml` and `backend/Dockerfile`, actions pinned by commit, Docker images by digest (`docs/development.md`, "Dependencies"). `tests/test_supply_chain.py` checks only the pinned actions. Docs-only changes (Markdown or `docs/`) skip every job. `.github/workflows/claude-review.yml` runs on ready PRs (not drafts, not Dependabot) and on every push to them: an AI security review, a documentation check ("Docs: current" or a finding), an advisory size check ("Size: OK" or a finding) and a check that reports every test that fails the "Test value" rule above. Every review ends with an advisory `Verdict:` line (`ready to merge` or `changes requested (N open)`); a re-review after a fix push judges the current state. A `@claude` comment by the owner requests one (comment-only). The `CLAUDE_CODE_OAUTH_TOKEN` secret expires about 2027-10-24 (`deployment/expirations.md`).

`.gitignore` covers every env, key and state file (`.env*`, `*.pem`, `*.key`, `local.settings.json`, `terraform.tfstate`, `.azure/`). None is tracked.

- **Merging:** the owner merges, except the bot and docs classes in the workspace `CLAUDE.md` (Git), which the coordinator merges.

Dependabot (`.github/dependabot.yml`) opens weekly PRs labelled `dependencies` for `pip` (Poetry, `/`), `npm` (`/frontend`), `github-actions` and the two Dockerfiles (`/backend`, `/frontend`). `cooldown: default-days: 14` holds back versions younger than two weeks. Minor and patch updates are grouped into one PR per ecosystem per run. Pip majors are separate PRs; npm majors are ignored (they need code changes, done by hand). Base images: Node majors (frontend) and Python majors and minors (backend, pinned to 3.13) are ignored; patches arrive. Dependabot alerts and security-update PRs are repo settings, not files.

Security (`.github/workflows/security.yml`, each job commented) runs on pull requests, weekly and on demand (`gh workflow run security.yml --ref main`), never on a merge to `main`. Required on `main` (ruleset id 11380504, file `.github/rulesets/main-protect.json`): `backend`, `frontend`, `frontend-build`, `gitleaks`, `workflow-lint`, `bandit`. Rename no job without changing the file and the ruleset: a missing required check blocks every merge. Apply a ruleset change only on the owner's yes (a repo setting): `gh api -X PUT repos/Fredheda/paper-podcasts/rulesets/11380504 --input .github/rulesets/main-protect.json`. `gitleaks`, `workflow-lint` and `bandit` block. `pip-audit` and `npm-audit` are advisory on PRs and fail the weekly run. `codeql` reports to the Security tab. Locally: `gitleaks git . --redact`, `actionlint`, `pipx run bandit==1.9.4 -r src backend scripts -lll`, `pipx run pip-audit==2.10.1 --path "$(poetry run python -c 'import sysconfig; print(sysconfig.get_path("purelib"))')" --ignore-vuln PYSEC-2026-2275` after `poetry install --with backend,dev` (audits the installed environment; CI audits the exported lock; dated ignore, see `deployment/expirations.md`), `cd frontend && npm audit --audit-level=high`.

Env vars: `ELEVENLABS_API_KEY` (required, audio); `STORAGE_BACKEND` (`local` default, or `azure` with `AZURE_STORAGE_ACCOUNT`, `AZURE_SQL_SERVER`, `AZURE_SQL_DATABASE`, and in Azure only `AZURE_CLIENT_ID`); `RATE_LIMIT_PER_MINUTE`. Defaults in `docs/development.md`. Anthropic (summaries, chat and the map) has no key: `src/services/anthropic_client.py` uses `ant auth login` locally and the managed identity in Azure, where `infra/main.bicep` sets the required `ANTHROPIC_TOKEN_AUDIENCE`, `ANTHROPIC_FEDERATION_RULE_ID` and `ANTHROPIC_ORGANIZATION_ID` (`deployment/infra.md`).

## Pipeline

`PaperPipeline.process_paper` (`src/pipeline/paper_pipeline.py`) runs four services in order: `ArxivService`, `PdfService` (`markitdown`), `SummaryService` (Claude), `SpeechService` (ElevenLabs). It then times the whiteboard to the audio. It writes and uploads every file itself; the services only return content. `ProcessingManager` (`src/services/processing_manager.py`) calls it from five worker threads and holds the queue in memory only.

The state machine (`python-statemachine`, `src/pipeline/paper_workflow.py`) goes `new → downloading → downloaded → extracting → extracted → summarizing → summarized → generating_audio → audio_generated → completed`, and any stage can go to `failed`. When changing the pipeline:

- Move `paper.status` only through workflow transitions (e.g. `workflow.complete_download()`).
- Call `_save(paper)` after each stage.
- There is no resume: queueing a paper again, after a failure or a success, runs and pays for every stage again.

## Agents

Summaries (`SummaryService`) and paper chat (`PaperChatAgent`) run on Claude Managed Agents and share `src/services/agent_session.py`. The agents (`agents/*.md`: model, system prompt and tools) and their environment (`environments/paper-chat.yaml`) are created with `ant apply`, never in code. The backend reads their IDs from the committed `claude-lock.json` and does not start without them. A change to these files takes effect only after `ant apply` (`deployment/infra.md`). `agents/*.md` is code, not docs: the owner merges a change to it.

The agents' tools only read (the library and, for the chat, arXiv), on purpose: paper text is untrusted, so a prompt injection can change nothing and start no paid processing. It could at most put words into an arXiv search; the prompt keeps uploads out of searches, no code does.

### Summaries

- One session per summary. The message holds the paper and the titles, abstracts and listen state of the finished papers. The agent may read up to 2 of them with `read_paper` to compare, only where it helps the listener.
- A library paper that cannot be read is left out of the comparison; the summary goes on.
- Managed Agents has no automatic model fallback, so a refused paper is run again on `FALLBACK_MODEL`.

### Uploaded PDFs

- An upload is a `Paper` whose ID is `upload-` plus a hash of the file, so the same file again replaces its earlier version. It has no authors, no arXiv link and no known date.
- Its folder is named by that ID, not by its title: two reports can have the same title.
- Its abstract is the start of its text, because the agents choose library papers by title and abstract.
- `PdfService` refuses a PDF with too little text (a scan, or one with a password) before the paid stages, for arXiv papers too.

### Voice and language

- Chosen on the Search page for the papers or uploads queued together, and not stored. Queueing a paper again replaces its one version.
- The language goes to the summary agent in the message of each paper, not in `agents/paper-summary.md`: the agent is shared by every environment.
- `src/models/narration.py` and `frontend/src/lib/narration.ts` list the same options. Offer only "Infinity" voices, and only languages that put spaces between words, or the captions break.

### Whiteboard

- The summary agent's answer is the summary's HTML, then the whiteboard as JSON between `<board>` and `</board>`. `SummaryService` splits them, so the board is never read aloud.
- A board is data, never markup or code, because paper text is untrusted: `src/models/board.py` allows a fixed list of shapes, and React draws them. Its limits, the prompts in `agents/paper-summary.md` and `agents/paper-chat.md`, and `frontend/src/lib/board.ts` (section size, letter width) must agree. So must the picture names in the prompts and in `frontend/src/lib/pictures.ts` (Lucide icons): for a name it does not know, the page draws only the label.
- Each step quotes a few spoken words. `time_board` (`src/services/whiteboard.py`) turns them into seconds with ElevenLabs' character timings. The page starts each drawing about a second before its words (`LEAD_SECONDS`). It draws the board from the audio position alone, so pause, seek and speed need no code.
- A missing or broken board costs neither the summary nor the audio. ElevenLabs does not document timings for `eleven_v4`: if it refuses them, `SpeechService` makes the audio without, and the paper has no board.

### Map of papers

- `GET /api/library/map` groups an owner's finished papers by topic and relates them. `PaperMapService` (`src/services/paper_map_service.py`) makes one Messages API call with structured output. It needs no tools, so it is not a managed agent: its model and prompt are in that file and need no `ant apply`.
- Claude gets the titles and abstracts, and which papers name another one's title in their text.
- The map is saved as `<owner>/map.json` and drawn again, and paid for again, only when the set of finished papers changed. `ProcessingManager` starts that when an owner's last queued paper has ended, so papers queued together cost one drawing. Until then the page gets the saved map. Opening the map catches up on a drawing that failed or that a restart cut off. **Redraw** on the page (`POST`) draws, and pays, in any case, except while a drawing is running: it then waits for that one.
- The page lays the map out itself and measures the covers to draw the lines. Screens under 1024px get no lines.

### Paper chat

- One session per conversation. The browser holds the session ID and sends it back; the backend reuses the session only if it belongs to this agent and has the same owner and selected papers. Otherwise it starts a new one with the papers and the earlier messages. After any error the browser drops the ID, so the next question starts a new session.
- The user can select up to 5 papers, which go in whole. For anything else the agent finds papers in the library itself, with `list_library` and `read_paper` (at most 5 reads per question), which the backend runs (`PaperLibrary`, `src/services/paper_library.py`).
- New papers: the agent searches arXiv (`search_arxiv`, at most 4 per question) and shows its choice with `suggest_papers`. The backend looks each paper up on arXiv again, so only the reason comes from the agent. Processing starts only when the user presses the card's button, which calls the normal `/api/jobs/enqueue`. Never give the agent a tool that starts it.
- An answer can hold drawings, in the whiteboard's shapes: `<board>` and a title, one shape as JSON on each line, `</board>`. It is text and not a tool call, because Managed Agents streams only text. `AnswerReader` (`src/services/whiteboard.py`) takes the shapes out line by line, so each one is drawn while Claude writes the next (`frontend/src/components/ChatDrawing.tsx`). A shape that breaks the format is left out; the text stays.
- The chat renders no images: paper text is untrusted, and an image address could leak the conversation.

## Owners

Everyone who signs in has their own library and queue. The owner is their Entra object ID, from the header that Easy Auth sets (`backend/app/owner.py`). There is no user table: a new person starts with an empty library.

- Every route that touches papers or jobs takes `owner: Owner`, and every store, library, pipeline and queue call takes the owner first. Never return or read a paper by its `arxiv_id` alone.
- Locally there is no sign-in, and the owner is `local`. In Azure a request without the header gets a 401.
- All owners share the five workers and the Claude and ElevenLabs accounts. The request limit is per owner.

## Storage

`ArtifactStore` and `MetadataStore` (`src/services/artifact_store.py`, `metadata_store.py`) are chosen once in `backend/app/state.py` by `STORAGE_BACKEND`: `local` is `LocalFileStorageService` (`data/papers/`) plus `SqliteMetadataService` (`data/podcasts.db`, table created on first use); `azure` is `BlobStorageService` plus `AzureSqlMetadataService`.

- Artifacts are always written to local disk first, then persisted through the store (a no-op for `local`, a Blob upload for `azure`). The container disk is ephemeral, so Blob Storage is what survives there. A failed artifact or metadata write stops the job. Recording the failure itself is best effort.
- Per-paper layout: `data/papers/<owner>/<name>/` holds `<name>.pdf`, `extracted/<name>.md`, `summaries/summary_<name>.txt`, `audio/<name>.mp3` and `board/<name>.json` (`null` without a board). `data/papers/<owner>/map.json` is the owner's map.

## Gotchas

- Read files using the row’s `cleaned_title` and `PaperArtifacts`. Older rows contain a title-based folder. New runs store `arxiv-<versionless ID>` for arXiv papers and the upload ID for PDFs. Reprocessing an old paper leaves its previous folder in place.
- Listen state (`listen_status` "unlistened" / "listened", `last_listened_at`) is persisted by `state.metadata_service.update_listen_status(...)` from `POST /api/library/{arxiv_id}/listen`, not by a `Paper` method. Processing a paper again resets it to "unlistened".
- No CORS middleware, on purpose: the browser only talks to its own origin, and `frontend/server.js` (prod) or `server.proxy` in `frontend/vite.config.ts` (dev) proxies `/api`. Prod backend has internal ingress only.
- `frontend/server.js` listens on `127.0.0.1` unless `HOST` is set; `frontend/Dockerfile` sets `HOST=0.0.0.0` so the container is reachable. Every local server binds loopback only.
- Chat errors: the stream's `error` event carries only the fixed messages in `backend/app/safe_errors.py`; the real error is logged through `redact()`, without a traceback. Never put `str(exc)` or a raw event in a response.
- The summary agent returns HTML, which `frontend/src/components/RichSummaryBlock.tsx` sanitises (`frontend/src/lib/summaryHtml.ts`) and renders.
- The look (colours, fonts, corners, motion, dark mode) is set in `frontend/src/styles.css`. Use its role names (`bg-surface`, `text-muted`), never a Tailwind palette colour, or dark mode breaks (the pink queue panel looks the same in both modes, so its `bg-white` is fine). Whatever floats at the bottom of the screen adds up `--tab-bar-space` and `--player-space`.
- Frontend polling pauses after `IDLE_PAUSE_MS` (60s) with no active job so the container apps can scale to zero. Do not remove it.
- Deploy: production changes only when the owner presses the **Deploy** workflow (main only, builds the chosen SHA's images if missing, rollback = an older SHA; see `deployment/github.md`). Every run waits in GitHub for the owner's approval (`production` requires the owner as reviewer). `scripts/ship.sh` is the laptop fallback and refuses a dirty tree on purpose. The deploy scripts have offline tests in `tests/deploy_scripts/` (a fake `az`). First request after idle is slow, and the shared serverless SQL DB can return transient 500s after a pause. Both are explained in `deployment/operations.md`.
