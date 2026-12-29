import { afterEach, describe, expect, it, vi } from 'vitest';
import { streamChat } from './api';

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
