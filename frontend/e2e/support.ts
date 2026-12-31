import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';

const backend = `http://127.0.0.1:${process.env.E2E_BACKEND_PORT ?? '8100'}`;

// Test routes live on the backend itself (not behind server.js), so these calls
// go to it directly.
async function resetBackend(request: APIRequestContext): Promise<void> {
  const response = await request.post(`${backend}/__reset`);
  expect(response.ok()).toBeTruthy();
}

export async function releaseGate(request: APIRequestContext): Promise<void> {
  const response = await request.post(`${backend}/__gate/release`);
  expect(response.ok()).toBeTruthy();
}

export type ChatRequest = { papers: unknown[]; messages: unknown[]; session_id: string | null };

export async function chatRequests(request: APIRequestContext): Promise<ChatRequest[]> {
  const response = await request.get(`${backend}/__chat_requests`);
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as ChatRequest[];
}

/** A one-page PDF with `text` as its text layer; a scan has none. */
export function makePdf(text: string): Buffer {
  const content = `BT /F1 4 Tf 20 700 Td (${text}) Tj ET`;
  return Buffer.from(
    [
      '%PDF-1.4',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 5000 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
      `4 0 obj << /Length ${content.length} >>`,
      'stream',
      content,
      'endstream endobj',
      '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
      'trailer << /Size 6 /Root 1 0 R >>',
      '%%EOF'
    ].join('\n')
  );
}

export const test = base.extend({
  page: async ({ page, request }, runTest) => {
    await resetBackend(request);
    const errors = watchPageErrors(page);
    await runTest(page);
    await releaseGate(request);
    expect(errors()).toEqual([]);
  }
});

function watchPageErrors(page: Page): () => string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
  });
  return () => errors;
}

// Setup through the API the UI itself uses (via server.js, the baseURL), so tests
// that are about something else skip the search and queue clicks.
export async function queueByApi(request: APIRequestContext, title: string): Promise<void> {
  const search = await request.post('/api/search', {
    data: { query: 'rag', exact_match: true, max_results: 5 }
  });
  const { papers } = (await search.json()) as { papers: { title: string }[] };
  const paper = papers.find((candidate) => candidate.title === title);
  expect(paper, `scripted paper "${title}"`).toBeDefined();
  const queued = await request.post('/api/jobs/enqueue', { data: { papers: [paper] } });
  expect(queued.ok()).toBeTruthy();
}
