import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PlayerControls } from '../hooks/useAudioPlayer';
import { useAudioTime } from '../hooks/useAudioTime';
import { coverFor, type CoverPalette } from '../lib/cover';
import { formatAuthors, formatClock } from '../lib/format';
import type { LibraryContent, LibraryItem } from '../types';
import { Icon } from './Icon';
import { PaperCover } from './PaperCover';
import { RichSummaryBlock } from './RichSummaryBlock';
import { SeekSlider } from './SeekSlider';

type Props = {
  audioRef: RefObject<HTMLAudioElement>;
  player: PlayerControls;
  paper: LibraryItem;
  content: LibraryContent | undefined;
  isLoadingContent: boolean;
  isListenUpdating: boolean;
  onToggleListenStatus: () => void;
  onOpenSummary: () => void;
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
  // The panel can offer a paper that is not in the player yet.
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
  onToggleListenStatus,
  onOpenSummary,
  onControlsVisibleChange
}: Props): JSX.Element {
  const controlsRef = useRef<HTMLDivElement>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const expanded = expandedId === paper.arxiv_id;
  const { palette } = coverFor(paper.arxiv_id);
  const loaded = player.loadedPaper?.arxiv_id === paper.arxiv_id;
  const playing = loaded && player.playing;
  const listened = paper.listen_status === 'listened';

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const observer = new IntersectionObserver(([entry]) => onControlsVisibleChange(entry.isIntersecting));
    observer.observe(controls);
    return () => observer.disconnect();
  }, [onControlsVisibleChange]);

  return (
    <section aria-label="Now playing" className="grid gap-3 lg:grid-cols-2 lg:gap-0">
      <div
        className="flex min-w-0 flex-col justify-between gap-6 rounded-[28px] p-5 lg:rounded-l-panel lg:rounded-r-none lg:p-8"
        style={{ background: palette.base, color: palette.ink }}
      >
        <div className="flex items-start gap-5 lg:gap-6">
          <PaperCover
            arxivId={paper.arxiv_id}
            className="w-[104px] rounded-[18px] shadow-[0_0_0_1px_rgb(0_0_0/0.22)] lg:w-[168px]"
          />
          <div className="min-w-0">
            <h2 className="line-clamp-4 text-2xl leading-[1.05] lg:text-[40px]">{paper.title}</h2>
            <p className="mt-2.5 text-sm font-medium">{formatAuthors(paper.authors)}</p>
          </div>
        </div>

        <div ref={controlsRef}>
          <SeekRow audioRef={audioRef} loaded={loaded} palette={palette} />
          <div className="mt-4 flex items-center justify-between">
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
                <Icon name="back" className="size-6.25" />
              </button>
              <button
                type="button"
                aria-label={playing ? 'Pause' : 'Play'}
                onClick={() => player.toggle(paper)}
                className="grid h-[68px] w-[68px] place-items-center rounded-full"
                style={{ background: palette.ink, color: palette.onInk }}
              >
                <Icon name={playing ? 'pause' : 'play'} className="size-7.5" />
              </button>
              <button
                type="button"
                aria-label="Forward 15 seconds"
                disabled={!loaded}
                onClick={() => player.skip(15)}
                className="grid h-11 w-11 place-items-center disabled:opacity-50"
              >
                <Icon name="forward" className="size-6.25" />
              </button>
            </div>
            <button
              type="button"
              aria-label="Listened"
              aria-pressed={listened}
              disabled={isListenUpdating}
              onClick={onToggleListenStatus}
              className="grid h-11 w-[62px] place-items-center rounded-full border-[1.5px] disabled:opacity-50"
              style={{
                borderColor: palette.ink,
                ...(listened && { background: palette.ink, color: palette.onInk })
              }}
            >
              <Icon name="check" className="size-5" />
            </button>
          </div>
        </div>
      </div>

      <div className="min-w-0 rounded-[28px] bg-surface p-5 lg:rounded-l-none lg:rounded-r-panel lg:px-8 lg:py-7">
        <div className="mb-3 hidden items-center gap-2 lg:flex">
          <h3 className="flex-1 text-[23px]">Summary</h3>
          {paper.arxiv_url && (
            <a href={paper.arxiv_url} target="_blank" rel="noreferrer" className="soft-btn">
              <Icon name="external" className="size-[1.0625rem]" />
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
              className="mt-1 flex min-h-11 items-center gap-2 text-[15px] font-semibold lg:hidden"
            >
              Read the summary
              <Icon name="chevronDown" className="size-4" />
            </button>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpandedId(expanded ? null : paper.arxiv_id)}
              className="mt-2 hidden min-h-11 items-center gap-2 text-[15px] font-semibold lg:flex"
            >
              {expanded ? 'Show less' : 'Keep reading'}
              <Icon name="chevronDown" className={`size-4 ${expanded ? 'rotate-180' : ''}`} />
            </button>
          </>
        )}
      </div>
    </section>
  );
}
