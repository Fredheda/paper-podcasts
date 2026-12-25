import { Alert } from '../components/Alert';
import { EmptyState } from '../components/EmptyState';
import { JobCard } from '../components/JobCard';
import { MetricCard } from '../components/MetricCard';
import type { Job, JobCounts } from '../types';

type Props = {
  counts: JobCounts;
  jobs: Job[];
  error: string | null;
};

export function QueuePage({ counts, jobs, error }: Props): JSX.Element {
  return (
    <section className="glass-card p-5 md:p-6">
      <div className="mb-5 flex flex-col gap-2">
        <h2 className="text-xl font-bold text-ink-950">Queue monitor</h2>
        <p className="text-sm text-slate-600">Live throughput and per-paper progress from the background workers.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Active" value={counts.active} accent="mint" />
        <MetricCard label="Queued" value={counts.queued} accent="slate" />
        <MetricCard label="Completed" value={counts.completed} accent="emerald" />
        <MetricCard label="Failed" value={counts.failed} accent="rose" />
      </div>

      {error && <Alert tone="error" message={error} className="mt-4" />}

      {!jobs.length ? (
        <EmptyState
          title="No jobs yet"
          description="Select papers from Search and enqueue them to see progress here."
          className="mt-6"
        />
      ) : (
        <div className="mt-6 grid gap-3">
          {jobs.map((job, index) => (
            <JobCard key={job.arxiv_id} job={job} index={index} />
          ))}
        </div>
      )}
    </section>
  );
}
