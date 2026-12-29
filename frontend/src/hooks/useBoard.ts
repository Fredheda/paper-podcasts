import { useEffect, useState } from 'react';
import { fetchBoard } from '../api';
import type { Board, LibraryItem } from '../types';

/** The paper's whiteboard, or null while it loads and for a paper without one. */
export function useBoard({ arxiv_id, audio_url }: LibraryItem): Board | null {
  const [loaded, setLoaded] = useState<{ arxivId: string; board: Board | null } | null>(null);

  useEffect(() => {
    // The board is saved together with the audio.
    if (!audio_url) return;
    let current = true;
    fetchBoard(arxiv_id)
      .then((board) => current && setLoaded({ arxivId: arxiv_id, board }))
      .catch(() => undefined); // The audio plays without it.
    return () => {
      current = false;
    };
  }, [arxiv_id, audio_url]);

  return loaded?.arxivId === arxiv_id ? loaded.board : null;
}
