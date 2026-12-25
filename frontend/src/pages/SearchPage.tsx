import type { FormEvent, RefObject } from 'react';
import { Alert } from '../components/Alert';
import { EmptyState } from '../components/EmptyState';
import { SearchResultCard } from '../components/SearchResultCard';
import type { Paper } from '../types';

type Props = {
  searchInputRef: RefObject<HTMLInputElement>;
  query: string;
  onQueryChange: (query: string) => void;
  exactMatch: boolean;
  onExactMatchChange: (exactMatch: boolean) => void;
  maxResults: number;
  onMaxResultsChange: (maxResults: number) => void;
  searching: boolean;
  searchError: string | null;
  searchResults: Paper[];
  selectedIds: Set<string>;
  selectedCount: number;
  queueMessage: string | null;
  onSearch: (event: FormEvent) => void;
  onEnqueue: () => void;
  onToggleSelection: (arxivId: string) => void;
};

export function SearchPage({
  searchInputRef,
  query,
  onQueryChange,
  exactMatch,
  onExactMatchChange,
  maxResults,
  onMaxResultsChange,
  searching,
  searchError,
  searchResults,
  selectedIds,
  selectedCount,
  queueMessage,
  onSearch,
  onEnqueue,
  onToggleSelection
}: Props): JSX.Element {
  return (
    <section className="glass-card p-5 md:p-6">
      <div className="mb-5 flex flex-col gap-2">
        <h2 className="text-xl font-bold text-ink-950">Search papers</h2>
        <p className="text-sm text-slate-600">Find papers, select multiple, and enqueue with one action.</p>
      </div>

      <form onSubmit={onSearch} className="grid gap-3 lg:grid-cols-[1fr_auto_auto_auto] lg:items-center">
        <input
          ref={searchInputRef}
          className="field"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Try: retrieval augmented generation"
          required
        />

        <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={exactMatch}
            onChange={(event) => onExactMatchChange(event.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Exact match
        </label>

        <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
          <span>Max</span>
          <input
            className="w-14 rounded-md border border-slate-200 px-2 py-1 text-right"
            type="number"
            min={1}
            max={20}
            value={maxResults}
            onChange={(event) => onMaxResultsChange(Number(event.target.value))}
          />
        </label>

        <button type="submit" className="primary-btn" disabled={searching}>
          {searching ? 'Searching...' : 'Search'}
        </button>
      </form>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="pill">Results: {searchResults.length}</span>
        <span className="pill">Selected: {selectedCount}</span>
        <button className="primary-btn ml-auto" onClick={onEnqueue} disabled={!selectedCount}>
          Queue selected papers
        </button>
      </div>

      {searchError && <Alert tone="error" message={searchError} className="mt-4" />}
      {queueMessage && <Alert tone="success" message={queueMessage} className="mt-4" />}

      {searchResults.length === 0 ? (
        <EmptyState
          title="No search results yet"
          description="Run a search to build your queue and start the pipeline."
          className="mt-6"
        />
      ) : (
        <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {searchResults.map((paper, index) => (
            <SearchResultCard
              key={paper.arxiv_id}
              paper={paper}
              index={index}
              selected={selectedIds.has(paper.arxiv_id)}
              onToggle={() => onToggleSelection(paper.arxiv_id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
