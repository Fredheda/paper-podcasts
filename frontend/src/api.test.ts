import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHAT_SILENCE_MS, streamChat } from './api';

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

describe('streamChat', () => {
  const handlers = () => ({
    controller: new AbortController(),
    onStatus: vi.fn(),
    onSession: vi.fn(),
    onToken: vi.fn(),
    onDrawing: vi.fn(),
    onStep: vi.fn(),
    onPapers: vi.fn(),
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

  it('reports a stream that ends without an answer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sseResponse(['event: status\ndata: {}\n\n'])));
    const h = handlers();

    await streamChat([], [], null, h);

    expect(h.onError).toHaveBeenCalledWith('The connection was lost. Please try again.');
    expect(h.onDone).not.toHaveBeenCalled();
  });

  it('gives up after a long silence', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
          })
      )
    );
    const h = handlers();

    const finished = streamChat([], [], null, h);
    await vi.advanceTimersByTimeAsync(CHAT_SILENCE_MS);
    await finished;
    vi.useRealTimers();

    expect(h.onError).toHaveBeenCalledWith('No answer for two minutes. Please try again.');
  });
});
