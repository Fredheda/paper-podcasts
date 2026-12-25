import type { PlayerControls } from '../hooks/useAudioPlayer';
import type { Job, LibraryItem } from '../types';
import { PaperCover } from './PaperCover';
import { PlayerIcon } from './PlayerIcon';

type Props = {
  job: Job;
  /** The library entry, once the paper has one. */
  paper: LibraryItem | undefined;
  player: PlayerControls;
};

function jobStatus(job: Job): { text: string; colour: string } {
  if (job.stage === 'failed') return { text: job.error ?? job.message, colour: 'text-bad' };
  if (job.stage === 'completed') return { text: 'Ready to play', colour: 'text-good' };
  return {
    text: job.queue_position === 1 ? 'Next in line' : `Number ${job.queue_position} in line`,
    colour: 'text-muted'
  };
}

export function JobRow({ job, paper, player }: Props): JSX.Element {
  const status = jobStatus(job);
  const playing = player.playing && player.loadedPaper?.arxiv_id === job.arxiv_id;

  return (
    <article className="flex animate-fade-in items-center gap-3.5 rounded-row bg-surface p-3">
      <PaperCover arxivId={job.arxiv_id} className="w-14 rounded-cover" />
      <div className="min-w-0 flex-1">
        <h3 className="font-sans text-[0.9375rem] leading-[1.3] font-[640] tracking-normal">{job.title}</h3>
        <p className={`mt-1 text-[0.8125rem] leading-[1.4] font-medium ${status.colour}`}>{status.text}</p>
      </div>
      {job.stage === 'completed' && paper?.audio_url && (
        <button
          type="button"
          aria-label={`${playing ? 'Pause' : 'Play'} ${job.title}`}
          onClick={() => player.toggle(paper)}
          className="grid size-11 flex-none place-items-center rounded-full bg-ink text-on-ink"
        >
          <PlayerIcon name={playing ? 'pause' : 'play'} />
        </button>
      )}
    </article>
  );
}
