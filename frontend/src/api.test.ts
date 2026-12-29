import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchLibraryContent, streamChat } from './api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function sseResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    }
  });
  return new Response(stream, { status: 200 });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('request helpers', () => {
  it('encodes the arXiv id in library URLs', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ arxiv_id: 'cs/0112017', summary_text: null }));
    vi.stubGlobal('fetch', fetchMock);

    await fetchLibraryContent('cs/0112017');

    expect(fetchMock.mock.calls[0][0]).toBe('/api/library/cs%2F0112017/content');
  });
});

describe('streamChat', () => {
  const handlers = () => ({
    onSession: vi.fn(),
    onToken: vi.fn(),
    onDone: vi.fn(),
    onError: vi.fn()
  });

  it('reassembles an event split across chunks', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        sseResponse([
          'event: token\ndata: {"te',
          'xt":"split"}\n\nevent: done\ndata: {}\n\n'
        ])
      )
    );
    const h = handlers();

    await streamChat([], [], null, h);

    expect(h.onToken).toHaveBeenCalledWith('split');
  });

  it('reports a failed HTTP response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 502 })));
    const h = handlers();

    await streamChat([], [], null, h);

    expect(h.onError).toHaveBeenCalledWith('Chat request failed (502).');
  });
});
