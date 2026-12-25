import { useMemo } from 'react';
import { ChatPanel } from '../ChatPanel';
import { Alert } from '../components/Alert';
import { EmptyState } from '../components/EmptyState';
import { LibraryCard } from '../components/LibraryCard';
import { MAX_CHAT_PAPERS } from '../lib/constants';
import type { LibraryContent, LibraryItem } from '../types';

export type LibraryStatusFilter = 'all' | 'completed' | 'in progress';
export type ListenFilter = 'all' | 'unlistened' | 'listened';

type Props = {
  library: LibraryItem[];
  error: string | null;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  statusFilter: LibraryStatusFilter;
  onStatusFilterChange: (filter: LibraryStatusFilter) => void;
  listenFilter: ListenFilter;
  onListenFilterChange: (filter: ListenFilter) => void;
  contentByPaperId: Record<string, LibraryContent>;
  contentLoadingIds: Set<string>;
  listenUpdatingIds: Set<string>;
  onToggleListenStatus: (item: LibraryItem) => void;
  selectedForChat: Set<string>;
  onToggleChat: (arxivId: string) => void;
  onClearChat: () => void;
};

export function LibraryPage({
  library,
  error,
  searchQuery,
  onSearchQueryChange,
  statusFilter,
  onStatusFilterChange,
  listenFilter,
  onListenFilterChange,
  contentByPaperId,
  contentLoadingIds,
  listenUpdatingIds,
  onToggleListenStatus,
  selectedForChat,
  onToggleChat,
  onClearChat
}: Props): JSX.Element {
  const selectedForChatPapers = useMemo(
    () => library.filter((item) => selectedForChat.has(item.arxiv_id)),
    [library, selectedForChat]
  );

  const filteredLibrary = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return library.filter((item) => {
      const statusMatch =
        statusFilter === 'all' ||
        (statusFilter === 'completed' ? item.status === 'completed' : item.status !== 'completed');

      const listenMatch =
        listenFilter === 'all' ||
        (listenFilter === 'listened' ? item.listen_status === 'listened' : item.listen_status === 'unlistened');

      const searchMatch =
        !query ||
        item.title.toLowerCase().includes(query) ||
        item.arxiv_id.toLowerCase().includes(query) ||
        item.authors.some((author) => author.name?.toLowerCase().includes(query));

      return statusMatch && listenMatch && searchMatch;
    });
  }, [library, statusFilter, listenFilter, searchQuery]);

  return (
    <>
      <section className="glass-card p-5 md:p-6">
        <div className="mb-5 flex flex-col gap-2">
          <h2 className="text-xl font-bold text-ink-950">Library</h2>
          <p className="text-sm text-slate-600">
            Filter by processing/listening status, play audio, and inspect summaries and extracted content.
          </p>
        </div>

        <label className="mb-3 block space-y-1 text-sm font-medium text-slate-700">
          Search
          <input
            type="search"
            className="field"
            placeholder="Filter by title, author, or arXiv ID"
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
          />
        </label>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="space-y-1 text-sm font-medium text-slate-700">
            Processing status
            <select
              className="field"
              value={statusFilter}
              onChange={(event) => onStatusFilterChange(event.target.value as LibraryStatusFilter)}
            >
              <option value="all">All</option>
              <option value="completed">Completed</option>
              <option value="in progress">In progress</option>
            </select>
          </label>

          <label className="space-y-1 text-sm font-medium text-slate-700">
            Listen status
            <select
              className="field"
              value={listenFilter}
              onChange={(event) => onListenFilterChange(event.target.value as ListenFilter)}
            >
              <option value="all">All</option>
              <option value="unlistened">Unlistened</option>
              <option value="listened">Listened</option>
            </select>
          </label>

          <div className="glass-card flex items-center justify-center rounded-xl px-3 py-2 text-sm font-semibold text-slate-600">
            Showing {filteredLibrary.length}
          </div>
          <div className="glass-card flex items-center justify-center rounded-xl px-3 py-2 text-sm font-semibold text-slate-600">
            Unlistened {library.filter((item) => item.listen_status === 'unlistened').length}
          </div>
        </div>

        {error && <Alert tone="error" message={error} className="mt-4" />}

        {!filteredLibrary.length ? (
          <EmptyState
            title="No library matches"
            description="Try changing filters or process additional papers from the Search tab."
            className="mt-6"
          />
        ) : (
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            {filteredLibrary.map((item, index) => (
              <LibraryCard
                key={`${item.arxiv_id}-${item.title}`}
                item={item}
                index={index}
                content={contentByPaperId[item.arxiv_id]}
                isLoadingContent={contentLoadingIds.has(item.arxiv_id)}
                isListenUpdating={listenUpdatingIds.has(item.arxiv_id)}
                inChat={selectedForChat.has(item.arxiv_id)}
                chatLimitReached={selectedForChat.size >= MAX_CHAT_PAPERS}
                onToggleChat={() => onToggleChat(item.arxiv_id)}
                onToggleListenStatus={() => onToggleListenStatus(item)}
              />
            ))}
          </div>
        )}
      </section>
      <ChatPanel
        selectedPapers={selectedForChatPapers}
        onClearSelection={onClearChat}
        onDeselect={onToggleChat}
      />
    </>
  );
}
