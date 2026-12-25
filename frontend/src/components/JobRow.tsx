import type { Job } from '../types';

function jobStatus(job: Job): { text: string; colour: string } {
  if (job.stage === 'failed') return { text: job.error ?? job.message, colour: 'text-bad' };
  if (job.stage === 'completed') return { text: 'Ready to play', colour: 'text-good' };
  return {
    text: job.queue_position === 1 ? 'Next in line' : `Number ${job.queue_position} in line`,
    colour: 'text-muted'
  };
}

export function JobRow({ job }: { job: Job }): JSX.Element {
  const status = jobStatus(job);

  return (
    <article className="flex animate-fade-in items-center gap-3.5 rounded-row bg-surface px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <h3 className="font-sans text-[0.9375rem] leading-[1.3] font-[640] tracking-normal">{job.title}</h3>
        <p className={`mt-1 text-[0.8125rem] leading-[1.4] font-medium ${status.colour}`}>{status.text}</p>
      </div>
    </article>
  );
}
