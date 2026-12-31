import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { fetchJobs, fetchLibrary, isServerError } from '../api';
import type { JobsResponse, LibraryItem } from '../types';

const POLL_INTERVAL_MS = 2500;
// After this long with no queued/active job, stop polling -- both container
// apps have a 5-minute scale-to-zero cooldown that never gets a chance to
// complete while something keeps polling every 2.5s, even with an idle tab.
const IDLE_PAUSE_MS = 60_000;
// The backend can't have scaled to zero sooner than this after an answer, so a
// slow answer before then means it is busy, not asleep.
const BACKEND_COOLDOWN_MS = 5 * 60_000;
// A backend that is awake answers well within this.
const SLOW_ANSWER_MS = 1500;
// Backend and database wake one after the other, in up to about 90 seconds.
const WAKE_LIMIT_MS = 3 * 60_000;

export type Connection = 'connecting' | 'online' | 'waking' | 'unreachable';

export type BackendData = {
  jobsData: JobsResponse | null;
  /** Null until the first answer. */
  library: LibraryItem[] | null;
  setLibrary: Dispatch<SetStateAction<LibraryItem[] | null>>;
  connection: Connection;
  /** Refresh now and resume polling. */
  wakePolling: () => void;
};

/** Polls the queue and the library, and rides out a sleeping backend or database. */
export function useBackendData(): BackendData {
  const [jobsData, setJobsData] = useState<JobsResponse | null>(null);
  const [library, setLibrary] = useState<LibraryItem[] | null>(null);
  const [connection, setConnection] = useState<Connection>('connecting');
  const wakePollingRef = useRef<() => void>(() => {});

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    let refreshPending = false;
    let pollUntil = 0;
    let lastAnswerAt = -Infinity;
    let failingSince: number | null = null;

    async function refresh(): Promise<void> {
      if (inFlight) return;
      inFlight = true;
      const startedAt = Date.now();
      const slowTimer = window.setTimeout(() => {
        if (!cancelled && startedAt - lastAnswerAt > BACKEND_COOLDOWN_MS) setConnection('waking');
      }, SLOW_ANSWER_MS);

      try {
        const [jobs, items] = await Promise.all([fetchJobs(), fetchLibrary()]);
        if (cancelled) return;
        setJobsData(jobs);
        setLibrary(items);
        setConnection('online');
        lastAnswerAt = Date.now();
        if (failingSince !== null || jobs.counts.active + jobs.counts.queued > 0) {
          pollUntil = lastAnswerAt + IDLE_PAUSE_MS;
        }
        failingSince = null;
      } catch (error) {
        if (cancelled) return;
        failingSince ??= Date.now();
        const keepTrying = Date.now() - failingSince < WAKE_LIMIT_MS;
        pollUntil = keepTrying ? Date.now() + IDLE_PAUSE_MS : 0;
        setConnection(keepTrying && isServerError(error) ? 'waking' : 'unreachable');
      } finally {
        window.clearTimeout(slowTimer);
        inFlight = false;
        if (!cancelled && refreshPending) {
          refreshPending = false;
          void refresh();
        }
      }
    }

    function wakePolling(): void {
      pollUntil = Date.now() + IDLE_PAUSE_MS;
      failingSince = null;
      // An older poll may have started before a successful enqueue.
      if (inFlight) refreshPending = true;
      else void refresh();
    }
    wakePollingRef.current = wakePolling;

    function handleVisibilityChange(): void {
      if (document.visibilityState === 'visible') wakePolling();
    }

    wakePolling();
    const timer = window.setInterval(() => {
      // Paused polls are skipped client-side, not just slowed down --
      // otherwise the backend never stops seeing traffic and can't scale to zero.
      if (Date.now() < pollUntil) void refresh();
    }, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return {
    jobsData,
    library,
    setLibrary,
    connection,
    wakePolling: () => wakePollingRef.current()
  };
}
