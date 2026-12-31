import { useEffect, useState } from 'react';
import { fetchPaperMap } from '../api';
import type { PaperMap } from '../types';

export type PaperMapState = {
  /** Null while it loads. */
  map: PaperMap | null;
  failed: boolean;
  retry: () => void;
};

/** Loads the map each time it is opened, so that it includes papers added since. */
export function usePaperMap(open: boolean): PaperMapState {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; map: PaperMap | null }>();

  useEffect(() => {
    if (!open) return;
    let current = true;
    fetchPaperMap()
      .then((map) => current && setResult({ attempt, map }))
      .catch(() => current && setResult({ attempt, map: null }));
    return () => {
      current = false;
    };
  }, [open, attempt]);

  const answer = result?.attempt === attempt ? result : undefined;
  return {
    map: answer?.map ?? null,
    failed: answer?.map === null,
    retry: () => setAttempt((previous) => previous + 1)
  };
}
