import { useEffect, useState } from 'react';
import { fetchLibraryContent } from '../api';
import type { LibraryContent, LibraryItem } from '../types';

type Result = { id: string; status: string; content?: LibraryContent; error?: string };

/** The library shows one summary at a time, in either the player or the reader. */
export function usePaperContent(paper?: LibraryItem) {
  const id = paper?.arxiv_id;
  const status = paper?.status;
  const [result, setResult] = useState<Result>();

  useEffect(() => {
    if (!id || !status) return;
    const controller = new AbortController();
    fetchLibraryContent(id, controller.signal)
      .then((content) => {
        if (!controller.signal.aborted) setResult({ id, status, content });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ id, status, error: 'Failed to load paper content.' });
      });
    return () => controller.abort();
  }, [id, status]);

  const current = result && result.id === id && result.status === status ? result : undefined;
  return { content: current?.content, isLoadingContent: !!paper && !current, error: current?.error };
}
