import { formatDateLabel, formatStage, stageTone } from '../lib/format';
import type { Job } from '../types';
import { Alert } from './Alert';

type Props = {
  job: Job;
  index: number;
};

export function JobCard({ job, index }: Props): JSX.Element {
  return (
    <article
      className="animate-[fade-in_300ms_ease-out_both] rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      style={{ animationDelay: `${Math.min(index * 35, 200)}ms` }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-ink-950">{job.title}</h3>
          <p className="mt-1 text-sm text-slate-500">{job.message}</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${stageTone(job.stage)}`}>
          {formatStage(job.stage)}
        </span>
      </div>

      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-gradient-to-r from-mint-500 to-cyan-500 transition-all"
          style={{ width: `${Math.round(job.progress * 100)}%` }}
        />
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
        <span>{job.is_active ? 'Running now' : job.queue_position ? `Queue #${job.queue_position}` : 'Idle'}</span>
        <span>Updated: {formatDateLabel(job.updated_at)}</span>
      </div>

      {job.error && <Alert tone="error" message={job.error} className="mt-3" />}
    </article>
  );
}
