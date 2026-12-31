import type { Narration } from './lib/narration';
import type {
  Board,
  ChatMessage,
  EnqueueResponse,
  JobsResponse,
  LibraryContent,
  LibraryItem,
  Paper,
  PaperMap,
  SearchResponse,
  SuggestedPaper
} from './types';

// Paths are same-origin: vite.config.ts (dev) and server.js (prod) forward /api
// to the backend.

class RequestError extends Error {
  constructor(readonly status: number) {
    super(`Request failed (${status}).`);
  }
}

/** True for the 5xx answers that a sleeping backend or database gives. */
export function isServerError(error: unknown): boolean {
  return error instanceof RequestError && error.status >= 500;
}

/** True when the server refuses what was sent, such as a file that is no PDF. */
export function isRefused(error: unknown): boolean {
  return error instanceof RequestError && error.status === 422;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...init
  });

  if (!response.ok) {
    throw new RequestError(response.status);
  }

  return (await response.json()) as T;
}

export async function searchPapers(
  query: string,
  exactMatch: boolean,
  maxResults: number
): Promise<Paper[]> {
  const data = await request<SearchResponse>('/api/search', {
    method: 'POST',
    body: JSON.stringify({
      query,
      exact_match: exactMatch,
      max_results: maxResults
    })
  });
  return data.papers;
}

export async function enqueuePapers(papers: Paper[], narration: Narration): Promise<EnqueueResponse> {
  return request<EnqueueResponse>('/api/jobs/enqueue', {
    method: 'POST',
    body: JSON.stringify({ papers, ...narration })
  });
}

export async function uploadPdf(file: File, title: string, narration: Narration): Promise<EnqueueResponse> {
  const body = new FormData();
  body.append('file', file);
  body.append('title', title);
  body.append('voice', narration.voice);
  body.append('language', narration.language);
  // No Content-Type of our own: the browser adds the form's boundary to its own.
  return request<EnqueueResponse>('/api/jobs/upload', { method: 'POST', headers: {}, body });
}

export async function fetchJobs(): Promise<JobsResponse> {
  return request<JobsResponse>('/api/jobs');
}

export async function fetchLibrary(): Promise<LibraryItem[]> {
  return request<LibraryItem[]>('/api/library');
}

export async function fetchLibraryContent(arxivId: string, signal?: AbortSignal): Promise<LibraryContent> {
  return request<LibraryContent>(`/api/library/${encodeURIComponent(arxivId)}/content`, { signal });
}

/** Null for a paper that has no whiteboard. */
export async function fetchBoard(arxivId: string): Promise<Board | null> {
  return request<Board | null>(`/api/library/${encodeURIComponent(arxivId)}/board`);
}

export async function fetchPaperMap(redraw: boolean): Promise<PaperMap> {
  return request<PaperMap>('/api/library/map', { method: redraw ? 'POST' : 'GET' });
}

export async function updateListenStatus(
  arxivId: string,
  listenStatus: 'listened' | 'unlistened'
): Promise<LibraryItem> {
  return request<LibraryItem>(`/api/library/${encodeURIComponent(arxivId)}/listen`, {
    method: 'POST',
    body: JSON.stringify({
      listen_status: listenStatus
    })
  });
}

/** What a chat without new text is waiting for. */
export type ChatStatus = 'connecting' | 'thinking' | 'searching' | 'searching_arxiv' | 'reading' | 'retrying';

export const CHAT_SILENCE_MS = 120_000;
const CONNECTION_LOST = 'The connection was lost. Please try again.';

export type ChatStreamHandlers = {
  /** `paper` is the title of the paper being read. */
  onStatus: (status: ChatStatus, paper?: string) => void;
  onSession: (sessionId: string) => void;
  onToken: (text: string) => void;
  onPapers: (papers: SuggestedPaper[]) => void;
  onDone: () => void;
  onError: (message: string) => void;
  controller: AbortController;
};

/** The words of a message, which the server puts into a new session. */
function asText({ role, content, papers = [] }: ChatMessage): { role: string; content: string } {
  const suggestions = papers.map((paper) => `Suggested paper: ${paper.title} (${paper.arxiv_id})`);
  return { role, content: [content, ...suggestions].join('\n') };
}

export async function streamChat(
  arxivIds: string[],
  messages: ChatMessage[],
  sessionId: string | null,
  handlers: ChatStreamHandlers
): Promise<void> {
  const { controller } = handlers;
  let silence: ReturnType<typeof setTimeout> | undefined;
  const restartSilence = (): void => {
    clearTimeout(silence);
    silence = setTimeout(() => {
      handlers.onError('No answer for two minutes. Please try again.');
      controller.abort();
    }, CHAT_SILENCE_MS);
  };

  restartSilence();
  try {
    const response = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({ arxiv_ids: arxivIds, messages: messages.map(asText), session_id: sessionId }),
      signal: controller.signal
    });

    if (!response.ok || !response.body) {
      handlers.onError(`Chat request failed (${response.status}).`);
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      restartSilence();
      buffer += decoder.decode(value, { stream: true });

      let idx: number;
      while ((idx = buffer.indexOf('\n\n')) !== -1) {
        const raw = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);

        let event = 'message';
        let data = '';
        for (const line of raw.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) data += line.slice(5).trim();
        }
        if (!data) continue;

        try {
          const parsed = JSON.parse(data);
          if (event === 'status') handlers.onStatus(parsed.status, parsed.paper);
          else if (event === 'session') handlers.onSession(parsed.session_id);
          else if (event === 'token') handlers.onToken(parsed.text ?? '');
          else if (event === 'papers') handlers.onPapers(parsed.papers);
          else if (event === 'done') {
            handlers.onDone();
            return;
          } else if (event === 'error') {
            handlers.onError(parsed.message ?? 'Unknown error');
            return;
          }
        } catch {
          // skip malformed events
        }
      }
    }
    handlers.onError(CONNECTION_LOST);
  } catch {
    if (!controller.signal.aborted) handlers.onError(CONNECTION_LOST);
  } finally {
    clearTimeout(silence);
  }
}
