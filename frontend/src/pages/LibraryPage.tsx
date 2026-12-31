import { useMemo, useState, type RefObject } from 'react';
import { ChatPanel } from '../ChatPanel';
import type { Processing } from '../components/SuggestedPaperCard';
import { ConnectionNotice } from '../components/ConnectionNotice';
import { EmptyState } from '../components/EmptyState';
import { LibraryCard } from '../components/LibraryCard';
import { NowPlaying } from '../components/NowPlaying';
import { PaperMapView } from '../components/PaperMapView';
import { SummaryReader } from '../components/SummaryReader';
import { Switch } from '../components/Switch';
import type { PlayerControls } from '../hooks/useAudioPlayer';
import type { Connection } from '../hooks/useBackendData';
import { usePaperContent } from '../hooks/usePaperContent';
import { usePaperMap } from '../hooks/usePaperMap';
import { MAX_CHAT_PAPERS } from '../lib/constants';
import type { LibraryItem } from '../types';

export type LibraryFilter = 'all' | 'toHear' | 'heard' | 'inProgress';

const FILTERS: { id: LibraryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'toHear', label: 'To hear' },
  { id: 'heard', label: 'Heard' },
  { id: 'inProgress', label: 'In progress' }
];

type View = 'covers' | 'map';

const GRID =
  'mt-[18px] grid grid-cols-2 gap-x-3.5 gap-y-6 md:grid-cols-[repeat(auto-fill,minmax(230px,1fr))] md:gap-x-[22px] md:gap-y-7';

function matchesFilter(item: LibraryItem, filter: LibraryFilter): boolean {
  if (filter === 'all') return true;
  if (item.status !== 'completed') return filter === 'inProgress';
  return filter === (item.listen_status === 'listened' ? 'heard' : 'toHear');
}

type Props = {
  /** Null until the first answer. */
  library: LibraryItem[] | null;
  connection: Connection;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  filter: LibraryFilter;
  onFilterChange: (filter: LibraryFilter) => void;
  listenUpdatingIds: Set<string>;
  onToggleListenStatus: (item: LibraryItem) => void;
  selectedForChat: Set<string>;
  onToggleChat: (arxivId: string) => void;
  onClearChat: () => void;
  audioRef: RefObject<HTMLAudioElement>;
  player: PlayerControls;
  onPlayerControlsVisibleChange: (visible: boolean) => void;
  readingId: string | null;
  onOpenSummary: (arxivId: string) => void;
  onCloseSummary: () => void;
  processing: Processing;
};

export function LibraryPage({
  library: loadedLibrary,
  connection,
  searchQuery,
  onSearchQueryChange,
  filter,
  onFilterChange,
  listenUpdatingIds,
  onToggleListenStatus,
  selectedForChat,
  onToggleChat,
  onClearChat,
  audioRef,
  player,
  onPlayerControlsVisibleChange,
  readingId,
  onOpenSummary,
  onCloseSummary,
  processing
}: Props): JSX.Element {
  const library = useMemo(() => loadedLibrary ?? [], [loadedLibrary]);
  const [view, setView] = useState<View>('covers');
  const [justListen, setJustListen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null);

  const selectedForChatPapers = useMemo(
    () => library.filter((item) => selectedForChat.has(item.arxiv_id)),
    [library, selectedForChat]
  );

  const shownPapers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return library.filter(
      (item) =>
        matchesFilter(item, filter) &&
        (!query ||
          item.title.toLowerCase().includes(query) ||
          item.arxiv_id.toLowerCase().includes(query) ||
          item.authors.some((author) => author.name?.toLowerCase().includes(query)))
    );
  }, [library, filter, searchQuery]);

  const finished = library.filter((item) => item.status === 'completed').map((item) => item.arxiv_id);
  const canMap = finished.length > 1;
  const paperMap = usePaperMap(view === 'map' && canMap, finished.join());

  const playable = library.filter((item) => item.audio_url);
  const featuredId = chosenId ?? player.loadedPaper?.arxiv_id;
  // Until a paper is chosen or played, the panel offers the next one to hear.
  const featured =
    library.find((item) => item.arxiv_id === featuredId) ??
    playable.find((item) => item.listen_status !== 'listened') ??
    playable[0];
  const reading = library.find((item) => item.arxiv_id === readingId);
  const { content, isLoadingContent, error } = usePaperContent(reading ?? (view === 'covers' ? featured : undefined));
  const isPlaying = (item: LibraryItem): boolean =>
    player.playing && player.loadedPaper?.arxiv_id === item.arxiv_id;

  function changeView(next: View): void {
    setView(next);
    // The covers' panel reports its controls itself once it is back.
    if (next === 'map') onPlayerControlsVisibleChange(false);
  }

  function showInPanel(item: LibraryItem): void {
    setChosenId(item.arxiv_id);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  function togglePlay(item: LibraryItem): void {
    setChosenId(item.arxiv_id);
    player.toggle(item);
  }

  function askAbout(item: LibraryItem): void {
    if (!selectedForChat.has(item.arxiv_id)) onToggleChat(item.arxiv_id);
    setChatOpen(true);
  }

  return (
    <>
      <ConnectionNotice
        connection={connection}
        wakingMessage="The site sleeps when nobody uses it. Your library will be here in about a minute."
        className="mb-5"
      />

      {error && <p role="alert" className="text-bad">{error}</p>}
      {reading ? (
        <SummaryReader
          item={reading}
          content={content}
          isLoadingContent={isLoadingContent}
          isListenUpdating={listenUpdatingIds.has(reading.arxiv_id)}
          playing={isPlaying(reading)}
          onBack={onCloseSummary}
          onTogglePlay={() => togglePlay(reading)}
          onToggleListenStatus={() => onToggleListenStatus(reading)}
          canAsk={
            reading.status === 'completed' &&
            (selectedForChat.has(reading.arxiv_id) || selectedForChat.size < MAX_CHAT_PAPERS)
          }
          onAsk={() => askAbout(reading)}
        />
      ) : (
        <>
          {view === 'covers' && featured && (
            <NowPlaying
              audioRef={audioRef}
              player={player}
              paper={featured}
              content={content}
              isLoadingContent={isLoadingContent}
              isListenUpdating={listenUpdatingIds.has(featured.arxiv_id)}
              justListen={justListen}
              onJustListenChange={setJustListen}
              onToggleListenStatus={() => onToggleListenStatus(featured)}
              onOpenSummary={() => onOpenSummary(featured.arxiv_id)}
              onControlsVisibleChange={onPlayerControlsVisibleChange}
            />
          )}

          <section className={view === 'covers' && featured ? 'mt-7 md:mt-8.5' : ''}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
              <h1 className={`text-[26px] md:text-3xl ${view === 'map' ? 'flex-1' : 'max-md:flex-1'}`}>Library</h1>
              <button
                type="button"
                aria-label="Open chat"
                onClick={() => setChatOpen(true)}
                className="inline-flex h-11 items-center rounded-full bg-bar px-[18px] text-sm font-semibold text-on-bar md:hidden"
              >
                Chat{selectedForChat.size > 0 ? ` (${selectedForChat.size})` : ''}
              </button>
              {view === 'map' && paperMap.map && canMap && (
                <button
                  type="button"
                  onClick={() => paperMap.load(true)}
                  className="soft-btn bg-surface max-md:order-last"
                >
                  Redraw
                </button>
              )}
              <Switch label="View" options={{ covers: 'Covers', map: 'Map' }} value={view} onChange={changeView} />
              {view === 'covers' && (
                <>
                  <div role="group" aria-label="Filter library" className="flex w-full overflow-x-auto md:w-auto md:flex-1">
                    {FILTERS.map(({ id, label }) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={filter === id}
                        onClick={() => onFilterChange(id)}
                        className={`min-h-11 shrink-0 rounded-full px-3.5 text-sm font-semibold md:px-[18px] ${
                          filter === id ? 'bg-surface text-ink' : 'text-muted'
                        }`}
                      >
                        {label} {loadedLibrary?.filter((item) => matchesFilter(item, id)).length}
                      </button>
                    ))}
                  </div>
                  <input
                    type="search"
                    aria-label="Filter by title, author or arXiv ID"
                    placeholder="Title, author or ID"
                    value={searchQuery}
                    onChange={(event) => onSearchQueryChange(event.target.value)}
                    className="h-[46px] w-full rounded-full bg-surface px-[18px] md:w-[280px]"
                  />
                </>
              )}
            </div>

            {!loadedLibrary ? (
              connection !== 'unreachable' && <LibraryPlaceholder />
            ) : view === 'map' ? (
              canMap ? (
                <PaperMapView
                  state={paperMap}
                  library={library}
                  selectedId={featured?.arxiv_id}
                  isPlaying={isPlaying}
                  onSelect={setChosenId}
                  onTogglePlay={togglePlay}
                  onOpenSummary={onOpenSummary}
                />
              ) : (
                <EmptyState
                  title="Nothing to connect yet"
                  description="The map shows how your papers relate, once at least two are finished."
                  className="mt-6"
                />
              )
            ) : !shownPapers.length ? (
              <EmptyState
                title="No library matches"
                description="Try changing filters or process additional papers from the Search tab."
                className="mt-6"
              />
            ) : (
              <div className={GRID}>
                {shownPapers.map((item) => (
                  <LibraryCard
                    key={item.arxiv_id}
                    item={item}
                    showing={item.arxiv_id === featured?.arxiv_id}
                    playing={isPlaying(item)}
                    inChat={selectedForChat.has(item.arxiv_id)}
                    chatLimitReached={selectedForChat.size >= MAX_CHAT_PAPERS}
                    onShow={() => showInPanel(item)}
                    onTogglePlay={() => togglePlay(item)}
                    onToggleChat={() => onToggleChat(item.arxiv_id)}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <ChatPanel
        isOpen={chatOpen}
        onOpenChange={setChatOpen}
        selectedPapers={selectedForChatPapers}
        onClearSelection={onClearChat}
        onDeselect={onToggleChat}
        processing={processing}
      />
    </>
  );
}

function LibraryPlaceholder(): JSX.Element {
  return (
    <div aria-hidden="true" className={GRID}>
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="animate-pulse">
          <div className="aspect-square rounded-row bg-surface" />
          <div className="mt-3 h-4 rounded-full bg-surface" />
          <div className="mt-2 h-3 w-1/2 rounded-full bg-surface" />
        </div>
      ))}
    </div>
  );
}
