import { ActiveJob } from '../components/ActiveJob';
import { ConnectionNotice } from '../components/ConnectionNotice';
import { EmptyState } from '../components/EmptyState';
import { JobRow } from '../components/JobRow';
import type { PlayerControls } from '../hooks/useAudioPlayer';
import type { Connection } from '../hooks/useBackendData';
import type { Job, JobCounts, LibraryItem } from '../types';

type Props = {
  counts: JobCounts;
  /** Null until the first answer. */
  jobs: Job[] | null;
  connection: Connection;
  library: LibraryItem[];
  player: PlayerControls;
};

export function QueuePage({ counts, jobs, connection, library, player }: Props): JSX.Element {
  const known = jobs ?? [];
  const active = known.filter((job) => job.is_active);
  const upNext = known.filter((job) => job.stage === 'queued');
  const finished = known.filter((job) => !job.is_active && job.stage !== 'queued');

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h1 className="page-title">Queue</h1>
        {jobs && (
          <p className="text-[0.9375rem] text-muted">
            {counts.active} active, {counts.queued} waiting, {counts.completed} done, {counts.failed} failed
          </p>
        )}
      </div>

      <ConnectionNotice
        connection={connection}
        wakingMessage="The queue will be here in about a minute."
        className="mt-5"
      />

      {jobs?.length === 0 && (
        <EmptyState title="Nothing in the queue" description="Pick papers in Search to turn them into audio." className="mt-6" />
      )}

      {active.length > 0 && (
        <div className="mt-5 grid gap-3">
          {active.map((job) => (
            <ActiveJob key={job.arxiv_id} job={job} />
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-x-7 gap-y-6 md:mt-8 md:grid-cols-2">
        <JobList title="Up next" jobs={upNext} library={library} player={player} />
        <JobList title="Finished" jobs={finished} library={library} player={player} />
      </div>
    </>
  );
}

function JobList({
  title,
  jobs,
  library,
  player
}: {
  title: string;
  jobs: Job[];
  library: LibraryItem[];
  player: PlayerControls;
}): JSX.Element | null {
  if (!jobs.length) return null;

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="mb-1 text-xl md:text-[1.5625rem]">{title}</h2>
      {jobs.map((job) => (
        <JobRow
          key={job.arxiv_id}
          job={job}
          paper={library.find((item) => item.arxiv_id === job.arxiv_id)}
          player={player}
        />
      ))}
    </section>
  );
}
