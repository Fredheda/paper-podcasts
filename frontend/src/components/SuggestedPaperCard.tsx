import { useState } from 'react';
import { formatAuthors, formatDay } from '../lib/format';
import type { Job, LibraryItem, Paper, SuggestedPaper } from '../types';
import { PaperCover } from './PaperCover';

export type Processing = {
  library: LibraryItem[];
  jobs: Job[];
  /** While the library is unknown, a press could pay for a paper that is already in it. */
  disabled: boolean;
  narrationLabel: string;
  process: (paper: Paper) => Promise<void>;
};

/** A new paper that Claude found. Only a press of its button starts paid work. */
export function SuggestedPaperCard({ paper, processing }: { paper: SuggestedPaper; processing: Processing }): JSX.Element {
  const [sending, setSending] = useState(false);
  const job = processing.jobs.find((entry) => entry.arxiv_id === paper.arxiv_id);
  const inLibrary =
    job?.stage === 'completed' ||
    processing.library.some((item) => item.arxiv_id === paper.arxiv_id && item.status === 'completed');
  const inQueue = !!job && job.stage !== 'completed' && job.stage !== 'failed';

  async function process(): Promise<void> {
    setSending(true);
    await processing.process(paper);
    setSending(false);
  }

  return (
    <article aria-label={`Suggested: ${paper.title}`} className="rounded-row bg-surface p-3.5">
      <div className="flex items-center gap-3">
        <PaperCover arxivId={paper.arxiv_id} className="w-16 rounded-cover" />
        <div className="min-w-0">
          <h3 className="text-lg leading-[1.15]">{paper.title}</h3>
          <p className="mt-1 text-[0.8125rem] leading-[1.4] text-muted">
            {formatAuthors(paper.authors)} · {formatDay(paper.published)}
          </p>
        </div>
      </div>
      <p className="my-2.5 leading-[1.45]">{paper.reason}</p>
      {inQueue ? (
        <p className="inline-flex min-h-11 items-center rounded-full bg-pink px-4.5 text-sm font-semibold text-on-pink">
          In the queue
        </p>
      ) : inLibrary ? (
        <p className="inline-flex min-h-11 items-center text-sm font-semibold text-good">In your library</p>
      ) : (
        <>
          {job?.error && <p className="mb-2.5 text-sm font-medium text-bad">{job.error}</p>}
          <button
            type="button"
            className="primary-btn"
            aria-label={`Process ${paper.title}`}
            disabled={processing.disabled || sending}
            onClick={() => void process()}
          >
            {sending ? 'Adding…' : 'Process'}
          </button>
        </>
      )}
    </article>
  );
}
