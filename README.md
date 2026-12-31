# Paper Podcasts

Turn arXiv papers and your own PDFs into rich summaries and listenable audio, then chat with the papers in your library.

Private deployment behind authentication, not publicly accessible.

<!-- screenshot -->

## What it does

- Search arXiv and queue one or several papers for processing, in the voice and language you choose.
- Upload your own PDFs, such as old reports, and have them treated the same way.
- Watch each job move through download, text extraction, summary and audio generation, with live stage and progress updates.
- Browse a library of processed papers, filtered by to hear, heard or in progress.
- Read an audio-friendly summary for each paper, rendered in the app. An arXiv paper also opens on arXiv.
- Watch a whiteboard draw itself in time with the audio, or just listen.
- Play the generated audio while you move around the app, change its speed, and mark papers as listened.
- See on a map how the papers in a library relate, and why.
- Give each person who signs in their own library and queue.
- Ask the chat for new papers: Claude searches arXiv, suggests papers that fit your library, and processes one only when you press its button.
- Chat with the whole library, or with papers you select; answers stream in and are grounded in the extracted paper text.

## How it works

```mermaid
flowchart LR
    UI["React SPA"] -->|"/api (proxied)"| API["FastAPI backend"]
    API --> PM["ProcessingManager<br/>(worker queue)"]
    PM --> P["PaperPipeline<br/>(state machine)"]
    P --> A["arXiv<br/>download"]
    P --> X["PDF to markdown<br/>(markitdown)"]
    P --> L["LLM summary<br/>(Claude Managed Agents)"]
    P --> T["Text-to-speech<br/>(ElevenLabs)"]
    API --> M["Map of related papers<br/>(Claude Messages API)"]
    API --> S[("Artifacts + metadata<br/>local, or Blob Storage + Azure SQL")]
    P --> S
    API -->|"SSE stream"| C["Paper chat<br/>(Claude Managed Agents)"]
```

A shared pipeline in `src/` takes each paper through four stages. A state machine
(`python-statemachine`) allows only valid status changes. A background
`ProcessingManager` runs up to five jobs at once and queues the rest.

Storage sits behind an artifact store and a metadata store. Locally these are the filesystem and
SQLite, with no cloud setup. In production they are Azure Blob Storage and Azure SQL.

The browser only ever talks to the web server that serves the React app, which proxies
`/api` to the backend. In production the backend has no public ingress.

## Tech stack

- **Python 3.13, FastAPI, uvicorn**: API, job queue and chat streaming (server-sent events).
- **python-statemachine**: the paper-processing state machine.
- **Claude Managed Agents**: paper summaries with their whiteboards, and paper chat.
- **Claude Messages API**: the map of related papers.
- **ElevenLabs API**: text-to-speech audio.
- **markitdown**: PDF to markdown extraction.
- **React, TypeScript, Vite, Tailwind CSS**: the web UI.
- **SQLite and the local filesystem / Azure SQL and Blob Storage**: storage, chosen with `STORAGE_BACKEND`.
- **Azure Container Apps, Bicep, Entra Easy Auth**: hosting, infrastructure as code and sign-in.
- **pytest, ruff, pyright, vitest, GitHub Actions**: tests, lint, type checking and CI.

## Repository layout

- `src/`: shared domain models, services and pipeline
- `backend/`: FastAPI API server
- `frontend/`: React UI
- `agents/`, `environments/`: the summary and chat agents, applied with `ant apply`
- `infra/`, `scripts/`: Azure infrastructure and deploy scripts

## More

- [Run it locally and run the checks](docs/development.md)
- [Deployment](deployment/README.md)
