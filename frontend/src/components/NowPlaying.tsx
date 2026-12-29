import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PlayerControls } from '../hooks/useAudioPlayer';
import { useAudioTime } from '../hooks/useAudioTime';
import { useBoard } from '../hooks/useBoard';
import { coverFor, type CoverPalette } from '../lib/cover';
import { formatAuthors, formatClock } from '../lib/format';
import type { LibraryContent, LibraryItem } from '../types';
import { PaperCover } from './PaperCover';
import { PlayerIcon } from './PlayerIcon';
import { RichSummaryBlock } from './RichSummaryBlock';
import { SeekSlider } from './SeekSlider';
import { Whiteboard } from './Whiteboard';

type Props = {
  audioRef: RefObject<HTMLAudioElement>;
  player: PlayerControls;
  paper: LibraryItem;
  content: LibraryContent | undefined;
  isLoadingContent: boolean;
  isListenUpdating: boolean;
  justListen: boolean;
  onJustListenChange: (justListen: boolean) => void;
  onToggleListenStatus: () => void;
  onOpenSummary: () => void;
  /** False too while the player holds another paper, which these controls don't reach. */
  onControlsVisibleChange: (visible: boolean) => void;
};

function SeekRow({
  audioRef,
  loaded,
  palette
}: {
  audioRef: RefObject<HTMLAudioElement>;
  loaded: boolean;
  palette: CoverPalette;
}): JSX.Element {
  const audioTime = useAudioTime(audioRef);
  // The player may hold another paper than the one shown here.
  const { time, duration } = loaded ? audioTime : { time: 0, duration: null };

  return (
    <div className="flex items-center gap-3.5 text-sm font-semibold tabular-nums">
      <span>{formatClock(time)}</span>
      <SeekSlider audioRef={audioRef} time={time} duration={duration} color={palette.ink} track={palette.track} />
      <span>{formatClock(duration)}</span>
    </div>
  );
}

export function NowPlaying({
  audioRef,
  player,
  paper,
  content,
  isLoadingContent,
  isListenUpdating,
  justListen,
  onJustListenChange,
  onToggleListenStatus,
  onOpenSummary,
  onControlsVisibleChange
}: Props): JSX.Element {
  const controlsRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const { palette } = coverFor(paper.arxiv_id);
  const loaded = player.loadedPaper?.arxiv_id === paper.arxiv_id;
  const playing = loaded && player.playing;
  const board = useBoard(paper);
  const showBoard = board !== null && !justListen;
  const listened = paper.listen_status === 'listened';

  function playFrom(seconds: number): void {
    if (!playing) player.toggle(paper);
    if (audioRef.current) audioRef.current.currentTime = seconds;
  }

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const observer = new IntersectionObserver(([entry]) => onControlsVisibleChange(loaded && entry.isIntersecting));
    observer.observe(controls);
    return () => observer.disconnect();
  }, [loaded, onControlsVisibleChange]);

  return (
    <section aria-label="Selected paper" className={`grid gap-3 ${showBoard ? '' : 'lg:grid-cols-2 lg:gap-0'}`}>
      {board && (
        <div className="min-w-0 lg:col-span-full lg:mb-3">
          <div role="group" aria-label="How to follow" className="mb-3 flex w-fit rounded-full bg-surface p-1">
            {['Board', 'Just listen'].map((label, index) => (
              <button
                key={label}
                type="button"
                aria-pressed={justListen === (index === 1)}
                onClick={() => onJustListenChange(index === 1)}
                className="min-h-11 rounded-full px-5 text-sm font-semibold aria-pressed:bg-ink aria-pressed:text-on-ink"
              >
                {label}
              </button>
            ))}
          </div>
          {showBoard && (
            <Whiteboard
              audioRef={audioRef}
              board={board}
              loaded={loaded}
              playing={playing}
              onToggle={() => player.toggle(paper)}
              onPlayFrom={playFrom}
            />
          )}
        </div>
      )}
      <div
        className={`flex min-w-0 flex-col justify-between rounded-[28px] ${
          showBoard ? 'gap-3 px-5 py-4 lg:flex-row lg:items-center lg:gap-10 lg:px-8' : 'gap-6 p-5 lg:rounded-l-panel lg:rounded-r-none lg:p-8'
        }`}
        style={{ background: palette.base, color: palette.ink }}
      >
        <div className={`flex gap-5 lg:gap-6 ${showBoard ? 'items-center lg:flex-1' : 'items-start'}`}>
          <PaperCover
            arxivId={paper.arxiv_id}
            className={`shadow-[0_0_0_1px_rgb(0_0_0/0.22)] ${showBoard ? 'w-14 rounded-cover' : 'w-[104px] rounded-[18px] lg:w-[168px]'}`}
          />
          <div className="min-w-0">
            <h2 className={`leading-[1.05] ${showBoard ? 'line-clamp-2 text-xl lg:text-2xl' : 'line-clamp-4 text-2xl lg:text-[40px]'}`}>{paper.title}</h2>
            <p className="mt-2.5 text-sm font-medium">{formatAuthors(paper.authors)}</p>
          </div>
        </div>

        <div ref={controlsRef} className={showBoard ? 'lg:flex-1' : ''}>
          <SeekRow audioRef={audioRef} loaded={loaded} palette={palette} />
          <div className={`flex items-center justify-between ${showBoard ? 'mt-2' : 'mt-4'}`}>
            <button
              type="button"
              aria-label={`Playback speed ${player.speed}×`}
              onClick={player.cycleSpeed}
              className="h-11 w-[62px] rounded-full border-[1.5px] border-current text-sm font-semibold"
            >
              {player.speed}×
            </button>
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                aria-label="Back 15 seconds"
                disabled={!loaded}
                onClick={() => player.skip(-15)}
                className="grid h-11 w-11 place-items-center disabled:opacity-50"
              >
                <PlayerIcon name="back" className="size-6.25" />
              </button>
              <button
                type="button"
                aria-label={playing ? 'Pause' : 'Play'}
                disabled={!paper.audio_url}
                onClick={() => player.toggle(paper)}
                className="grid h-[68px] w-[68px] place-items-center rounded-full disabled:opacity-50"
                style={{ background: palette.ink, color: palette.onInk }}
              >
                <PlayerIcon name={playing ? 'pause' : 'play'} className="size-7.5" />
              </button>
              <button
                type="button"
                aria-label="Forward 15 seconds"
                disabled={!loaded}
                onClick={() => player.skip(15)}
                className="grid h-11 w-11 place-items-center disabled:opacity-50"
              >
                <PlayerIcon name="forward" className="size-6.25" />
              </button>
            </div>
            <button
              type="button"
              aria-pressed={listened}
              disabled={isListenUpdating}
              onClick={onToggleListenStatus}
              className="h-11 rounded-full border-[1.5px] px-3 text-sm font-semibold disabled:opacity-50"
              style={{
                borderColor: palette.ink,
                ...(listened && { background: palette.ink, color: palette.onInk })
              }}
            >
              Heard
            </button>
          </div>
        </div>
      </div>

      <div className={`min-w-0 rounded-[28px] bg-surface p-5 lg:px-8 lg:py-7 ${showBoard ? '' : 'lg:rounded-l-none lg:rounded-r-panel'}`}>
        <div className="mb-3 hidden items-center gap-2 lg:flex">
          <h3 className="flex-1 text-[23px]">Summary</h3>
          {paper.arxiv_url && (
            <a href={paper.arxiv_url} target="_blank" rel="noreferrer" className="soft-btn">
              arXiv
            </a>
          )}
        </div>
        <div className={`overflow-hidden max-h-[3.36rem] max-lg:[&_:is(h1,h2,h3,h4)]:hidden ${expanded ? 'lg:max-h-none' : 'lg:max-h-[232px]'}`}>
          <RichSummaryBlock summaryText={content?.summary_text ?? ''} isLoading={isLoadingContent} />
        </div>
        {content?.summary_text && (
          <>
            <button
              type="button"
              onClick={onOpenSummary}
              className="mt-1 flex min-h-11 items-center text-[15px] font-semibold lg:hidden"
            >
              Read the summary
            </button>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
              className="mt-2 hidden min-h-11 items-center text-[15px] font-semibold lg:flex"
            >
              {expanded ? 'Show less' : 'Keep reading'}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
