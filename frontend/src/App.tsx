import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { enqueuePapers, searchPapers, updateListenStatus } from './api';
import { AppHeader } from './components/AppHeader';
import type { Tab } from './components/NavBar';
import { PlayerBar } from './components/PlayerBar';
import { Toast, type ToastTone } from './components/Toast';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { useBackendData } from './hooks/useBackendData';
import { useUploads } from './hooks/useUploads';
import { MAX_CHAT_PAPERS } from './lib/constants';
import { formatPaperCount } from './lib/format';
import { DEFAULT_NARRATION, describeNarration } from './lib/narration';
import { LibraryPage, type LibraryFilter } from './pages/LibraryPage';
import { QueuePage } from './pages/QueuePage';
import { SearchPage } from './pages/SearchPage';
import type { EnqueueResponse, LibraryItem, Paper } from './types';

type ToastState = { tone: ToastTone; message: string };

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
  const [narration, setNarration] = useState(DEFAULT_NARRATION);
  const uploads = useUploads();
  const [queueMessage, setQueueMessage] = useState<string | null>(null);

  const { jobsData, library, setLibrary, connection, wakePolling } = useBackendData();

  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('all');
  const [librarySearchQuery, setLibrarySearchQuery] = useState<string>('');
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
  const showPlayerBar = !(tab === 'library' && !readingId && playerPanelVisible);

  function openSummary(arxivId: string): void {
    if (tab !== 'library') libraryScrollRef.current = 0;
    else if (!readingId) libraryScrollRef.current = window.scrollY;
    setTab('library');
    setReadingId(arxivId);
  }

  function closeSummary(): void {
    setReadingId(null);
    window.requestAnimationFrame(() => window.scrollTo(0, libraryScrollRef.current));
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

  function showQueue({ queued_count, skipped_count }: EnqueueResponse): void {
    setQueueMessage(`Queued ${queued_count}, skipped ${skipped_count} already active/queued.`);
    setToast({ tone: 'success', message: `Queued ${formatPaperCount(queued_count)}` });
    wakePolling();
    setTab('queue');
  }

  async function onEnqueue(): Promise<void> {
    if (!selectedPapers.length) return;

    setSearchError(null);
    setQueueMessage(null);
    try {
      const result = await enqueuePapers(selectedPapers, narration);
      setSelectedIds(new Set());
      showQueue(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to enqueue papers.';
      setSearchError(message);
      setToast({ tone: 'error', message });
    }
  }

  async function processSuggested(paper: Paper): Promise<void> {
    try {
      await enqueuePapers([paper], narration);
      setToast({ tone: 'success', message: `Queued ${formatPaperCount(1)}` });
      wakePolling();
    } catch (error) {
      setToast({ tone: 'error', message: error instanceof Error ? error.message : 'Failed to enqueue papers.' });
    }
  }

  async function onUpload(): Promise<void> {
    const { result, error } = await uploads.send(narration);
    if (error) {
      wakePolling(); // Some files may have succeeded.
      setToast({ tone: 'error', message: error });
    } else showQueue(result);
  }

  function toggleSelection(arxivId: string): void {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(arxivId)) next.delete(arxivId);
      else next.add(arxivId);
      return next;
    });
  }

  async function onToggleListenStatus(item: LibraryItem): Promise<void> {
    const nextStatus = item.listen_status === 'listened' ? 'unlistened' : 'listened';

    setListenUpdatingIds((previous) => new Set(previous).add(item.arxiv_id));

    try {
      const updatedItem = await updateListenStatus(item.arxiv_id, nextStatus);
      setLibrary((previous) =>
        (previous ?? []).map((entry) => (entry.arxiv_id === updatedItem.arxiv_id ? updatedItem : entry))
      );
      setToast({
        tone: 'success',
        message: `${nextStatus === 'listened' ? 'Marked as listened' : 'Marked as unlistened'}: ${updatedItem.title}`
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update listen status.';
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
        onTabChange={setTab}
        unfinishedCount={queueCounts.active + queueCounts.queued}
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
            narration={narration}
            onNarrationChange={setNarration}
            queueMessage={queueMessage}
            connection={connection}
            onSearch={onSearch}
            onEnqueue={onEnqueue}
            uploads={uploads}
            onUpload={onUpload}
            onToggleSelection={toggleSelection}
          />
        )}

        {tab === 'queue' && (
          <QueuePage
            counts={queueCounts}
            jobs={jobsData?.jobs ?? null}
            connection={connection}
            library={library ?? []}
            player={player}
          />
        )}

        {tab === 'library' && (
          <LibraryPage
            library={library}
            connection={connection}
            searchQuery={librarySearchQuery}
            onSearchQueryChange={setLibrarySearchQuery}
            filter={libraryFilter}
            onFilterChange={setLibraryFilter}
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
            processing={{
              library: library ?? [],
              jobs: jobsData?.jobs ?? [],
              disabled: connection !== 'online',
              narrationLabel: describeNarration(narration),
              process: processSuggested
            }}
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
