import type { RefObject } from 'react';
import { useAudioTime } from '../hooks/useAudioTime';
import { formatClock } from '../lib/format';
import type { LibraryItem } from '../types';
import { PaperCover } from './PaperCover';
import { PlayerIcon } from './PlayerIcon';
import { SeekSlider } from './SeekSlider';

type Props = {
  audioRef: RefObject<HTMLAudioElement>;
  paper: LibraryItem;
  playing: boolean;
  onToggle: () => void;
  onOpen: () => void;
};

/** The compact player shown wherever the large Library panel is not on screen. */
export function PlayerBar({ audioRef, paper, playing, onToggle, onOpen }: Props): JSX.Element {
  const { time, duration } = useAudioTime(audioRef);

  return (
    <section aria-label="Player" className="player-bar">
      <PaperCover arxivId={paper.arxiv_id} className="w-12 rounded-cover" />
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left md:flex-[0_1_210px]">
        <span className="block truncate text-sm font-semibold md:text-[15px]">{paper.title}</span>
        <span className="mt-0.5 block text-xs tabular-nums text-on-bar-muted md:text-[13px]">
          {formatClock(time)} of {formatClock(duration)}
        </span>
      </button>
      <SeekSlider
        audioRef={audioRef}
        time={time}
        duration={duration}
        color="var(--color-on-bar)"
        track="var(--color-bar-track)"
        className="hidden md:block"
      />
      <button
        type="button"
        aria-label={playing ? 'Pause' : 'Play'}
        onClick={onToggle}
        className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-on-bar text-bar"
      >
        <PlayerIcon name={playing ? 'pause' : 'play'} className="size-5.5" />
      </button>
    </section>
  );
}
