import type { FormEvent, RefObject } from 'react';
import { Alert } from '../components/Alert';
import { ConnectionNotice } from '../components/ConnectionNotice';
import { EmptyState } from '../components/EmptyState';
import { SearchResultCard } from '../components/SearchResultCard';
import { SelectField } from '../components/SelectField';
import type { Connection } from '../hooks/useBackendData';
import { formatPaperCount } from '../lib/format';
import { LANGUAGES, VOICES, type Narration } from '../lib/narration';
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
  narration: Narration;
  onNarrationChange: (narration: Narration) => void;
  queueMessage: string | null;
  connection: Connection;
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
  narration,
  onNarrationChange,
  queueMessage,
  connection,
  onSearch,
  onEnqueue,
  onToggleSelection
}: Props): JSX.Element {
  return (
    <>
      <h1 className="page-title">What should we read you?</h1>

      <form
        onSubmit={onSearch}
        className="mt-4.5 flex flex-col gap-x-7 gap-y-2.5 md:mt-6 lg:flex-row lg:items-center"
      >
        <div className="flex h-14.5 flex-1 items-center gap-3 rounded-full bg-surface pr-[7px] pl-5 outline-offset-2 outline-ink has-[input:focus-visible]:outline-2 max-lg:flex-none md:h-18 md:pr-[9px] md:pl-7">
          <input
            ref={searchInputRef}
            className="min-w-0 flex-1 bg-transparent text-[1.0625rem] font-medium outline-none md:text-[1.3125rem]"
            aria-label="Search arXiv"
            aria-keyshortcuts="/"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Try: retrieval augmented generation"
            required
          />
          <button type="submit" className="primary-btn max-md:px-4.5 md:h-13.5 md:px-7.5" disabled={searching}>
            {searching ? 'Searching...' : 'Search'}
          </button>
        </div>

        <div className="flex items-center gap-4.5 px-1 text-[0.9375rem] font-medium">
          <label className="flex min-h-11 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={exactMatch}
              onChange={(event) => onExactMatchChange(event.target.checked)}
              className="check size-6"
            />
            Exact match
          </label>

          <label className="flex items-center gap-2">
            Up to
            <input
              className="h-11 w-16 rounded-cover bg-surface text-center"
              type="number"
              min={1}
              max={20}
              value={maxResults}
              onChange={(event) => onMaxResultsChange(Number(event.target.value))}
            />
          </label>
        </div>
      </form>

      <ConnectionNotice
        connection={connection}
        wakingMessage="Your first search may take a moment. You can queue papers in about a minute."
        className="mt-3.5"
      />
      {searchError && <Alert tone="error" message={searchError} className="mt-3.5" />}
      {queueMessage && <Alert tone="success" message={queueMessage} className="mt-3.5" />}

      {searchResults.length === 0 ? (
        <EmptyState
          title="No papers to show"
          description="Search for a topic, then pick the papers you want to hear."
          className="mt-6"
        />
      ) : (
        <>
          <div className="my-3.5 flex flex-wrap items-center gap-x-5 gap-y-2.5 rounded-card bg-bar p-2.5 pl-5 text-on-bar">
            <p className="flex-1 text-[0.9375rem] font-semibold">
              {selectedCount
                ? `${selectedCount} of ${searchResults.length} selected`
                : `${formatPaperCount(searchResults.length)} found`}
            </p>
            <div className="flex gap-3 text-[0.9375rem] font-medium max-lg:order-last max-lg:w-full max-md:flex-col max-md:pr-2.5">
              <SelectField
                label="Voice"
                options={VOICES}
                value={narration.voice}
                onChange={(voice) => onNarrationChange({ ...narration, voice })}
              />
              <SelectField
                label="Language"
                options={LANGUAGES}
                value={narration.language}
                onChange={(language) => onNarrationChange({ ...narration, language })}
              />
            </div>
            <button type="button" className="highlight-btn focus-visible:outline-on-bar max-md:px-4" onClick={onEnqueue} disabled={!selectedCount || connection !== 'online'}>
              {selectedCount ? `Queue ${formatPaperCount(selectedCount)}` : 'Queue papers'}
            </button>
          </div>
          <div className="grid gap-2.5 md:gap-3">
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
        </>
      )}
    </>
  );
}
