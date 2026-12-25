import { formatAuthors } from '../lib/format';
import type { Paper } from '../types';

type Props = {
  paper: Paper;
  index: number;
  selected: boolean;
  onToggle: () => void;
};

export function SearchResultCard({ paper, index, selected, onToggle }: Props): JSX.Element {
  return (
    <article
      className={`animate-[fade-in_320ms_ease-out_both] rounded-2xl border bg-white p-4 shadow-sm transition ${
        selected ? 'border-mint-500 ring-4 ring-mint-500/15' : 'border-slate-200 hover:border-slate-300'
      }`}
      style={{ animationDelay: `${Math.min(index * 45, 260)}ms` }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300"
            checked={selected}
            onChange={onToggle}
          />
          Select
        </label>
        <span className="pill">{paper.arxiv_id}</span>
      </div>

      <h3 className="line-clamp-2 text-base font-bold text-ink-950">{paper.title}</h3>
      <p className="mt-1 text-xs text-slate-500">{formatAuthors(paper.authors)}</p>
      <p className="mt-3 line-clamp-5 text-sm leading-relaxed text-slate-700">{paper.abstract}</p>
    </article>
  );
}
