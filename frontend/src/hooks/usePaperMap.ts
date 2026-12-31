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
  const [result, setResult] = useState<{ map: PaperMap | null }>();

  useEffect(() => {
    if (!open) return;
    let current = true;
    fetchPaperMap()
      .then((map) => current && setResult({ map }))
      .catch(() => current && setResult({ map: null }));
    return () => {
      current = false;
      // A failure must not show while the next try loads.
      setResult((last) => (last?.map ? last : undefined));
    };
  }, [open, attempt]);

  return {
    map: result?.map ?? null,
    failed: result?.map === null,
    retry: () => setAttempt((previous) => previous + 1)
  };
}
