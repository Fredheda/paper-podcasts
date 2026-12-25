import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  checkHealth,
  enqueuePapers,
  fetchJobs,
  fetchLibrary,
  fetchLibraryContent,
  searchPapers,
  updateListenStatus
} from './api';
import { AppHeader } from './components/AppHeader';
import type { Tab } from './components/NavBar';
import { PlayerBar } from './components/PlayerBar';
import { Toast, type ToastTone } from './components/Toast';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { MAX_CHAT_PAPERS } from './lib/constants';
import { formatPaperCount } from './lib/format';
import { LibraryPage, type LibraryFilter } from './pages/LibraryPage';
import { QueuePage } from './pages/QueuePage';
import { SearchPage } from './pages/SearchPage';
import type { JobsResponse, LibraryContent, LibraryItem, Paper } from './types';

type ToastState = { tone: ToastTone; message: string };

const POLL_INTERVAL_MS = 2500;
// After this long with no queued/active job, stop polling -- both container
// apps have a 5-minute scale-to-zero cooldown that never gets a chance to
// complete while something keeps polling every 2.5s, even with an idle tab.
const IDLE_PAUSE_MS = 60_000;

export default function App(): JSX.Element {
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [tab, setTab] = useState<Tab>('search');
  const [query, setQuery] = useState('large language models');
  const [exactMatch, setExactMatch] = useState(true);
  const [maxResults, setMaxResults] = useState(5);

  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<Paper[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [queueMessage, setQueueMessage] = useState<string | null>(null);

  const [jobsData, setJobsData] = useState<JobsResponse | null>(null);
  const [jobsError, setJobsError] = useState<string | null>(null);

  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [libraryError, setLibraryError] = useState<string | null>(null);

  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);

  // Refs, not state: read/written from the polling interval and from
  // event handlers without needing to re-run the polling effect.
  const idlePausedRef = useRef(false);
  const idleTimerRef = useRef<number | null>(null);
  const refreshNowRef = useRef<() => void>(() => {});

  function wakePolling(): void {
    idlePausedRef.current = false;
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    refreshNowRef.current();
  }

  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('all');
  const [librarySearchQuery, setLibrarySearchQuery] = useState<string>('');
  const [contentByPaperId, setContentByPaperId] = useState<Record<string, LibraryContent>>({});
  const [contentLoadingIds, setContentLoadingIds] = useState<Set<string>>(new Set());
  const [listenUpdatingIds, setListenUpdatingIds] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<ToastState | null>(null);
  const [selectedForChat, setSelectedForChat] = useState<Set<string>>(new Set());

  // The audio element lives here, outside the tabs, so it keeps playing when
  // the page around it changes.
  const audioRef = useRef<HTMLAudioElement>(null);
  const player = useAudioPlayer(audioRef);
  const { loadedPaper } = player;
  const [readingId, setReadingId] = useState<string | null>(null);
  const [playerPanelVisible, setPlayerPanelVisible] = useState(true);
  const libraryScrollRef = useRef(0);
  const showPlayerBar = loadedPaper !== null && !(tab === 'library' && !readingId && playerPanelVisible);

  function openSummary(arxivId: string): void {
    if (tab === 'library' && !readingId) libraryScrollRef.current = window.scrollY;
    setTab('library');
    setReadingId(arxivId);
  }

  function closeSummary(): void {
    setReadingId(null);
    window.requestAnimationFrame(() => window.scrollTo(0, libraryScrollRef.current));
  }

  function changeTab(next: Tab): void {
    if (next === 'library' && tab === 'library' && readingId) closeSummary();
    setTab(next);
  }

  function toggleChatSelection(arxivId: string): void {
    setSelectedForChat((prev) => {
      const next = new Set(prev);
      if (next.has(arxivId)) {
        next.delete(arxivId);
      } else if (next.size < MAX_CHAT_PAPERS) {
        next.add(arxivId);
      }
      return next;
    });
  }

  const selectedPapers = useMemo(
    () => searchResults.filter((paper) => selectedIds.has(paper.arxiv_id)),
    [searchResults, selectedIds]
  );

  useEffect(() => {
    async function bootstrap(): Promise<void> {
      try {
        await checkHealth();
        setBackendOnline(true);
      } catch {
        setBackendOnline(false);
      }
    }

    void bootstrap();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    function handleGlobalShortcuts(event: KeyboardEvent): void {
      const target = event.target as HTMLElement | null;
      const isTextInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        Boolean(target?.isContentEditable);

      if (event.key === '/' && !isTextInput) {
        event.preventDefault();
        setTab('search');
        searchInputRef.current?.focus();
        setToast({ tone: 'info', message: 'Focused search. Shortcut: 1/2/3 switches tabs.' });
        return;
      }

      if (isTextInput || event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === '1') setTab('search');
      if (event.key === '2') setTab('queue');
      if (event.key === '3') setTab('library');
    }

    window.addEventListener('keydown', handleGlobalShortcuts);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function refresh(): Promise<void> {
      try {
        const [jobs, items] = await Promise.all([fetchJobs(), fetchLibrary()]);
        if (cancelled) return;
        setJobsData(jobs);
        setLibrary(items);
        setJobsError(null);
        setLibraryError(null);
      } catch (error) {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : 'Failed to fetch backend data.';
        setJobsError(message);
        setLibraryError(message);
      }
    }

    refreshNowRef.current = () => void refresh();

    void refresh();
    const timer = window.setInterval(() => {
      // Paused polls are skipped client-side, not just slowed down --
      // otherwise the backend never stops seeing traffic and can't scale to
      // zero. See the idle-timer and visibilitychange effects below for how
      // idlePausedRef gets set and cleared.
      if (!idlePausedRef.current) void refresh();
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const hasActivity = (jobsData?.counts.active ?? 0) > 0 || (jobsData?.counts.queued ?? 0) > 0;

    if (hasActivity) {
      idlePausedRef.current = false;
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      return;
    }

    if (idleTimerRef.current === null) {
      idleTimerRef.current = window.setTimeout(() => {
        idlePausedRef.current = true;
        idleTimerRef.current = null;
      }, IDLE_PAUSE_MS);
    }
  }, [jobsData]);

  useEffect(() => {
    function handleVisibilityChange(): void {
      if (document.visibilityState === 'visible') wakePolling();
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  async function onSearch(event: FormEvent): Promise<void> {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    wakePolling();
    setSearching(true);
    setSearchError(null);
    setQueueMessage(null);

    try {
      const papers = await searchPapers(trimmed, exactMatch, maxResults);
      setSearchResults(papers);
      setSelectedIds(new Set());
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Search failed.';
      setSearchError(message);
    } finally {
      setSearching(false);
    }
  }

  async function onEnqueue(): Promise<void> {
    if (!selectedPapers.length) return;

    wakePolling();
    try {
      const result = await enqueuePapers(selectedPapers);
      setQueueMessage(`Queued ${result.queued_count}, skipped ${result.skipped_count} already active/queued.`);
      setToast({
        tone: 'success',
        message: `Queued ${formatPaperCount(result.queued_count)}`
      });
      setSelectedIds(new Set());
      const jobs = await fetchJobs();
      setJobsData(jobs);
      setTab('queue');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to enqueue papers.';
      setQueueMessage(message);
      setToast({ tone: 'error', message });
    }
  }

  function toggleSelection(arxivId: string): void {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(arxivId)) next.delete(arxivId);
      else next.add(arxivId);
      return next;
    });
  }

  async function loadContentForPaper(arxivId: string): Promise<void> {
    // Only skip once we actually have summary text: the content endpoint
    // returns summary_text: null (200, not 404) whenever the summary blob
    // doesn't exist yet, which is true from right after the download stage
    // (papers are upserted into the metadata store per-stage, well before
    // summarize runs) -- caching that null forever would mean a paper's
    // summary never appears once it's ready, short of a full page reload.
    if (contentByPaperId[arxivId]?.summary_text) return;
    if (contentLoadingIds.has(arxivId)) return;

    setContentLoadingIds((previous) => new Set(previous).add(arxivId));

    try {
      const content = await fetchLibraryContent(arxivId);
      setContentByPaperId((previous) => ({ ...previous, [arxivId]: content }));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load paper content.';
      setLibraryError(message);
    } finally {
      setContentLoadingIds((previous) => {
        const next = new Set(previous);
        next.delete(arxivId);
        return next;
      });
    }
  }

  // Keyed off id:status pairs, not just ids -- a status change (e.g. a paper
  // advancing past the summarize stage) needs to re-trigger the fetch below,
  // since that's when summary_text actually becomes available.
  const libraryContentKey = library.map((item) => `${item.arxiv_id}:${item.status}`).join(',');

  useEffect(() => {
    // Keyed off a stable string, not the `library` array itself -- the 2.5s
    // poll (POLL_INTERVAL_MS) replaces `library` with a new array reference
    // every tick even when its contents haven't changed, which would
    // otherwise re-run this effect constantly. loadContentForPaper's own
    // cache/in-flight guards make repeat calls for papers that already have
    // summary text a no-op regardless, but keying off id:status avoids even
    // attempting those.
    if (!libraryContentKey) return;
    for (const entry of libraryContentKey.split(',')) {
      const arxivId = entry.slice(0, entry.lastIndexOf(':'));
      void loadContentForPaper(arxivId);
    }
    // loadContentForPaper is recreated every render; depending on it would
    // re-run this effect on each poll tick, which the stable key avoids.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libraryContentKey]);

  async function onToggleListenStatus(item: LibraryItem): Promise<void> {
    const nextStatus = item.listen_status === 'listened' ? 'unlistened' : 'listened';

    setListenUpdatingIds((previous) => new Set(previous).add(item.arxiv_id));

    try {
      const updatedItem = await updateListenStatus(item.arxiv_id, nextStatus);
      setLibrary((previous) => previous.map((entry) => (entry.arxiv_id === updatedItem.arxiv_id ? updatedItem : entry)));
      setToast({
        tone: 'success',
        message: `${nextStatus === 'listened' ? 'Marked as listened' : 'Marked as unlistened'}: ${updatedItem.title}`
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update listen status.';
      setLibraryError(message);
      setToast({ tone: 'error', message });
    } finally {
      setListenUpdatingIds((previous) => {
        const next = new Set(previous);
        next.delete(item.arxiv_id);
        return next;
      });
    }
  }

  const queueCounts = jobsData?.counts || { active: 0, queued: 0, completed: 0, failed: 0 };

  return (
    <>
      <AppHeader
        tab={tab}
        onTabChange={changeTab}
        unfinishedCount={queueCounts.active + queueCounts.queued}
        backendOnline={backendOnline}
      />

      <main className="mx-auto w-full max-w-[85rem] px-4 pt-7.5 pb-[calc(var(--tab-bar-space)+var(--player-space)+5.5rem)] md:px-9">
        {tab === 'search' && (
          <SearchPage
            searchInputRef={searchInputRef}
            query={query}
            onQueryChange={setQuery}
            exactMatch={exactMatch}
            onExactMatchChange={setExactMatch}
            maxResults={maxResults}
            onMaxResultsChange={setMaxResults}
            searching={searching}
            searchError={searchError}
            searchResults={searchResults}
            selectedIds={selectedIds}
            selectedCount={selectedPapers.length}
            queueMessage={queueMessage}
            onSearch={onSearch}
            onEnqueue={onEnqueue}
            onToggleSelection={toggleSelection}
          />
        )}

        {tab === 'queue' && (
          <QueuePage
            counts={queueCounts}
            jobs={jobsData?.jobs ?? []}
            error={jobsError}
            library={library}
            player={player}
          />
        )}

        {tab === 'library' && (
          <LibraryPage
            library={library}
            error={libraryError}
            searchQuery={librarySearchQuery}
            onSearchQueryChange={setLibrarySearchQuery}
            filter={libraryFilter}
            onFilterChange={setLibraryFilter}
            contentByPaperId={contentByPaperId}
            contentLoadingIds={contentLoadingIds}
            listenUpdatingIds={listenUpdatingIds}
            onToggleListenStatus={onToggleListenStatus}
            selectedForChat={selectedForChat}
            onToggleChat={toggleChatSelection}
            onClearChat={() => setSelectedForChat(new Set())}
            audioRef={audioRef}
            player={player}
            onPlayerControlsVisibleChange={setPlayerPanelVisible}
            readingId={readingId}
            onOpenSummary={openSummary}
            onCloseSummary={closeSummary}
          />
        )}
      </main>

      <audio
        ref={audioRef}
        preload="none"
        onPlay={() => player.setPlaying(true)}
        onPause={() => player.setPlaying(false)}
        onError={() => {
          player.setPlaying(false);
          setToast({ tone: 'error', message: 'This audio could not be played.' });
        }}
      />
      {loadedPaper && showPlayerBar && (
        <PlayerBar
          audioRef={audioRef}
          paper={loadedPaper}
          playing={player.playing}
          onToggle={() => player.toggle(loadedPaper)}
          onOpen={() => openSummary(loadedPaper.arxiv_id)}
        />
      )}
      {toast && <Toast tone={toast.tone} message={toast.message} />}
    </>
  );
}
