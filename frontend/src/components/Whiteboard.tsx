import { memo, useMemo, type RefObject } from 'react';
import { useAudioFrame } from '../hooks/useAudioFrame';
import { drawnPart, moves, opacityOf, penAt, planBoard, pointAlong, progressOf, viewAt, type Drawing } from '../lib/board';
import type { Board } from '../types';
import { BoardFigure } from './BoardFigure';

const FLOW_SECONDS = 2.4;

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
  opacity,
  age
}: {
  drawing: Drawing;
  progress: number;
  opacity: number;
  age: number;
}): JSX.Element {
  const { label, strokes, ring, figure, flow } = drawing;
  const color = COLORS[drawing.color];

  if (figure) {
    return (
      <g transform={`translate(${figure.left} ${figure.top})`}>
        <BoardFigure figure={figure} color={color} progress={progress} age={age} />
      </g>
    );
  }
  if (label) {
    const written = Math.ceil(progress * label.text.length);
    return (
      <text
        x={label.x}
        y={label.y}
        fontSize={label.size}
        fill={color}
        textAnchor="middle"
        stroke="var(--color-surface)"
        strokeWidth={label.size / 4}
        paintOrder="stroke"
      >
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
      {flow &&
        age > 0 &&
        [0, 1 / 3, 2 / 3].map((offset) => {
          const [x, y] = pointAlong(strokes[0], (age / FLOW_SECONDS + offset) % 1);
          return <circle key={offset} cx={x} cy={y} r={8} fill="var(--color-board-gold)" stroke="var(--color-surface)" strokeWidth={2} />;
        })}
    </g>
  );
});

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
  const pen = started ? penAt(plan, time) : null;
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
          {started &&
            plan.drawings
              .filter((drawing) => drawing.start <= time)
              .map((drawing, index) => (
                <Shape
                  key={index}
                  drawing={drawing}
                  progress={still ? 1 : progressOf(drawing, time)}
                  opacity={opacityOf(drawing, time)}
                  age={!still && moves(drawing) ? Math.max(0, time - drawing.end) : 0}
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
