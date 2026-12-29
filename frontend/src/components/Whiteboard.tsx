import { memo, useMemo, type RefObject } from 'react';
import { useAudioFrame } from '../hooks/useAudioFrame';
import { drawnPart, opacityOf, penAt, planBoard, progressOf, viewAt, type Drawing } from '../lib/board';
import type { Board } from '../types';

const COLORS: Record<Drawing['color'], string> = {
  ink: 'var(--color-ink)',
  muted: 'var(--color-muted)',
  red: 'var(--color-board-red)',
  blue: 'var(--color-board-blue)',
  green: 'var(--color-board-green)',
  gold: 'var(--color-board-gold)',
  plum: 'var(--color-board-plum)'
};

const Shape = memo(function Shape({
  drawing,
  progress,
  opacity
}: {
  drawing: Drawing;
  progress: number;
  opacity: number;
}): JSX.Element {
  const { label, strokes, ring } = drawing;
  const color = COLORS[drawing.color];

  if (label) {
    const written = Math.ceil(progress * label.text.length);
    return (
      <text x={label.x} y={label.y} fontSize={label.size} fill={color} textAnchor="middle">
        {label.text.slice(0, written)}
        <tspan opacity={0}>{label.text.slice(written)}</tspan>
      </text>
    );
  }
  return (
    <g fill="none" stroke={color} strokeWidth={ring ? 8 : 5} strokeLinecap="round" strokeLinejoin="round" opacity={opacity}>
      {drawnPart(strokes, progress).map((stroke, index) => (
        <polyline key={index} points={stroke.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} />
      ))}
    </g>
  );
});

type Props = {
  audioRef: RefObject<HTMLAudioElement>;
  board: Board;
  /** The player may hold another paper than this board's. */
  loaded: boolean;
  playing: boolean;
};

/** A board that a pen draws in time with the audio. */
export function Whiteboard({ audioRef, board, loaded, playing }: Props): JSX.Element {
  const audioTime = useAudioFrame(audioRef, playing);
  const time = loaded ? audioTime : 0;
  const plan = useMemo(() => planBoard(board), [board]);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const started = time > 0;
  const view = viewAt(plan, time, still);
  const pen = started ? penAt(plan, time) : null;
  const caption = board.captions.findLast(({ start }) => start <= time);
  const currentSection = plan.sectionStarts.reduce(
    (latest, start, section) => (start <= time && start >= (plan.sectionStarts[latest] ?? -1) ? section : latest),
    -1
  );

  return (
    <div className="overflow-hidden rounded-[28px] bg-surface lg:rounded-panel">
      <div className="relative">
        <svg
          role="img"
          aria-label="Whiteboard, drawn as the audio plays"
          viewBox={view.join(' ')}
          className="block h-[250px] w-full font-hand font-semibold md:h-[44vh] md:min-h-[300px]"
        >
          {started &&
            plan.drawings
              .filter((drawing) => drawing.start <= time)
              .map((drawing, index) => (
                <Shape
                  key={index}
                  drawing={drawing}
                  progress={still ? 1 : progressOf(drawing, time)}
                  opacity={opacityOf(drawing, time)}
                />
              ))}
          {pen && !still && (
            <g transform={`translate(${pen[0].toFixed(1)} ${pen[1].toFixed(1)})`} stroke="var(--color-surface)" strokeWidth={3}>
              <path d="M0 0L9-22L52-65L68-49L25-6Z" fill="var(--color-tomato)" />
              <path d="M0 0L9-22L25-6Z" fill="var(--color-ink)" />
            </g>
          )}
        </svg>
        {!started && (
          <p className="absolute inset-0 grid place-items-center p-6 text-center font-hand text-2xl font-semibold">
            Press play and the board draws itself
          </p>
        )}
      </div>
      <div className="bg-bar px-5 py-3 text-on-bar lg:px-8">
        <p className="min-h-[3em] leading-normal lg:min-h-[1.5em]">{started && caption?.text}</p>
        <div role="group" aria-label="Parts of the board" className="mt-2 flex gap-1.5">
          {board.sections.map((title, section) => {
            const start = plan.sectionStarts[section];
            return (
              start !== undefined && (
                <button
                  key={section}
                  type="button"
                  disabled={!loaded}
                  aria-current={section === currentSection}
                  onClick={() => {
                    if (audioRef.current) audioRef.current.currentTime = start;
                  }}
                  className="min-h-11 min-w-0 flex-1 truncate rounded-full px-2.5 text-sm font-semibold text-on-bar-muted aria-[current=true]:bg-on-bar aria-[current=true]:text-bar"
                >
                  {title}
                </button>
              )
            );
          })}
        </div>
      </div>
    </div>
  );
}
