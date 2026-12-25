import type { RefObject } from 'react';
import type { LibraryItem } from '../types';
import { Icon } from './Icon';
import { PaperCover } from './PaperCover';
import { SeekBar } from './SeekBar';

type Props = {
  audioRef: RefObject<HTMLAudioElement>;
  paper: LibraryItem;
  playing: boolean;
  onToggle: () => void;
  onOpen: () => void;
};

/** The compact player shown wherever the large Library panel is not on screen. */
export function PlayerBar({ audioRef, paper, playing, onToggle, onOpen }: Props): JSX.Element {
  return (
    <section aria-label="Player" className="player-bar">
      <PaperCover arxivId={paper.arxiv_id} className="w-12 rounded-[14px]" />
      <div className="grid min-w-0 flex-1 gap-1 md:grid-cols-[minmax(0,210px)_1fr] md:items-center md:gap-4">
        <button type="button" onClick={onOpen} className="truncate text-left text-sm font-semibold">
          {paper.title}
        </button>
        <SeekBar audioRef={audioRef} loaded color="#ffffff" track="#48635d" />
      </div>
      <button
        type="button"
        aria-label={playing ? 'Pause' : 'Play'}
        onClick={onToggle}
        className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white text-[#10302b]"
      >
        <Icon name={playing ? 'pause' : 'play'} size={22} />
      </button>
    </section>
  );
}
