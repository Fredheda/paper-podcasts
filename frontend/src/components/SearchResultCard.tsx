import { formatAuthors, formatDay } from '../lib/format';
import type { Paper } from '../types';
import { PaperCover } from './PaperCover';

type Props = {
  paper: Paper;
  index: number;
  selected: boolean;
  onToggle: () => void;
};

export function SearchResultCard({ paper, index, selected, onToggle }: Props): JSX.Element {
  return (
    <article
      className={`relative flex animate-fade-in items-start gap-3.5 rounded-card bg-surface p-3.5 md:gap-5.5 md:p-4.5 ${
        selected ? 'inset-ring-3 inset-ring-ink' : ''
      }`}
      style={{ animationDelay: `${Math.min(index * 45, 260)}ms` }}
    >
      <PaperCover arxivId={paper.arxiv_id} className="w-16 rounded-cover md:w-29" />
      <div className="min-w-0 flex-1">
        <h2 className="text-lg leading-[1.15] md:text-[1.375rem]">{paper.title}</h2>
        <p className="mt-1.5 text-[0.8125rem] leading-[1.4] text-muted">
          {formatAuthors(paper.authors)} · {formatDay(paper.published)} · {paper.arxiv_id}
        </p>
        <p className="mt-2 hidden max-w-[86ch] text-[0.9375rem] md:line-clamp-2">{paper.abstract}</p>
      </div>
      <label className="cursor-pointer after:absolute after:inset-0">
        <span className="sr-only">Select {paper.title}</span>
        <input type="checkbox" className="check relative z-10" checked={selected} onChange={onToggle} />
      </label>
    </article>
  );
}
