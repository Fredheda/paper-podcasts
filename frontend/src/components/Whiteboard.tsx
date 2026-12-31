import { useMemo, type RefObject } from 'react';
import { useAudioFrame } from '../hooks/useAudioFrame';
import { planBoard, progressOf, viewAt } from '../lib/board';
import type { Board } from '../types';
import { BoardDrawings } from './BoardDrawings';

type Props = {
  audioRef: RefObject<HTMLAudioElement>;
  board: Board;
  /** The player may hold another paper than this board's. */
  loaded: boolean;
  playing: boolean;
  onToggle: () => void;
  onPlayFrom: (seconds: number) => void;
};

/** A board that a pen draws in time with the audio. */
export function Whiteboard({ audioRef, board, loaded, playing, onToggle, onPlayFrom }: Props): JSX.Element {
  const audioTime = useAudioFrame(audioRef, playing);
  const time = loaded ? audioTime : 0;
  const plan = useMemo(() => planBoard(board), [board]);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const started = time > 0;
  const view = viewAt(plan, time, still);
  const sentence = board.captions.findLast(([word]) => word.start <= time);
  const currentPart = plan.parts.findLast((part) => part.start <= time);

  return (
    <div className="overflow-hidden rounded-[28px] bg-surface lg:rounded-panel">
      {/* A shortcut for the mouse and touch; the Play button is the control. */}
      <div className="relative cursor-pointer" onClick={onToggle}>
        <svg
          role="img"
          aria-label="Whiteboard, drawn as the audio plays"
          viewBox={view.join(' ')}
          className="block h-[250px] w-full font-hand font-semibold md:h-[44vh] md:min-h-[300px]"
        >
          {started && <BoardDrawings plan={plan} time={time} still={still} />}
        </svg>
        {!started && (
          <p className="absolute inset-0 grid place-items-center p-6 text-center font-hand text-2xl font-semibold">
            Press play and the board draws itself
          </p>
        )}
      </div>
      <div className="bg-bar px-5 py-3 text-on-bar lg:px-8">
        <p className="min-h-[3em] leading-normal text-on-bar-muted lg:min-h-[1.5em]">
          {started &&
            sentence?.map((word, index) => (
              <span key={index} className={word.start <= time ? 'text-on-bar' : ''}>
                {word.text}{' '}
              </span>
            ))}
        </p>
        <div role="group" aria-label="Parts of the board" className="mt-1 flex gap-1.5">
          {plan.parts.map((part) => (
            <button
              key={part.start}
              type="button"
              aria-label={`Play from ${part.title}`}
              aria-current={started && part === currentPart}
              onClick={() => onPlayFrom(part.start)}
              className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-1.5 text-left text-sm text-on-bar-muted aria-[current=true]:text-on-bar"
            >
              <span className="w-full truncate max-md:hidden">{part.title}</span>
              <span className="block h-1.5 w-full overflow-hidden rounded-full bg-bar-track">
                <span
                  className="block h-full bg-tomato"
                  style={{ width: `${started ? progressOf(part, time) * 100 : 0}%` }}
                />
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
