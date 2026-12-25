import type { JobCounts } from '../types';
import { StatCard } from './StatCard';

type Props = {
  counts: JobCounts;
  librarySize: number;
};

export function AppHeader({ counts, librarySize }: Props): JSX.Element {
  return (
    <header className="glass-card relative overflow-hidden p-5 md:p-7">
      <div className="pointer-events-none absolute -top-20 right-0 h-60 w-60 rounded-full bg-coral-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-16 -left-14 h-52 w-52 rounded-full bg-mint-500/20 blur-3xl" />

      <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl space-y-3">
          <p className="pill">Paper Podcasts Platform</p>
          <h1 className="text-3xl font-black tracking-tight text-ink-950 md:text-5xl">
            Discover, process, and listen to research at production speed.
          </h1>
          <p className="text-sm text-slate-600 md:text-base">
            Designed for async paper operations with queue visibility, rich library tools, and clear status feedback.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatCard label="Active" value={String(counts.active)} />
          <StatCard label="Queued" value={String(counts.queued)} />
          <StatCard label="Done" value={String(counts.completed)} />
          <StatCard label="Library" value={String(librarySize)} />
        </div>
      </div>
    </header>
  );
}
