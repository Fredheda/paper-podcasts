import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchPaperMap } from '../api';
import type { PaperMap } from '../types';

export type PaperMapState = {
  /** Null while it loads. */
  map: PaperMap | null;
  failed: boolean;
  load: (redraw: boolean) => void;
};

/** Loads the map when it is opened, and again when `finishedPapers` changes while it is open. */
export function usePaperMap(open: boolean, finishedPapers: string): PaperMapState {
  const latest = useRef(0);
  const [result, setResult] = useState<{ map: PaperMap | null }>();

  const load = useCallback((redraw: boolean): void => {
    latest.current += 1;
    const id = latest.current;
    // An old map stays while a newer one loads. A failure and a map to replace do not.
    setResult((last) => (last?.map && !redraw ? last : undefined));
    fetchPaperMap(redraw)
      .then((map) => id === latest.current && setResult({ map }))
      .catch(() => id === latest.current && setResult({ map: null }));
  }, []);

  useEffect(() => {
    if (open) load(false);
  }, [open, finishedPapers, load]);

  return { map: result?.map ?? null, failed: result?.map === null, load };
}
