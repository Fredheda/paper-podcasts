import { memo } from 'react';
import { dotsAlong, drawnPart, moves, opacityOf, penAt, progressOf, type BoardPlan, type Drawing } from '../lib/board';
import { BoardFigure } from './BoardFigure';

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
        dotsAlong(strokes[0], age).map(([x, y], index) => (
          <circle key={index} cx={x} cy={y} r={6} fill="var(--color-board-gold)" stroke="none" />
        ))}
    </g>
  );
});

type Props = {
  plan: BoardPlan;
  time: number;
  /** For people who asked for less motion: shapes appear finished, without a pen. */
  still: boolean;
};

/** What is on a board at `time`, and the pen that draws it. */
export function BoardDrawings({ plan, time, still }: Props): JSX.Element {
  const pen = still ? null : penAt(plan, time);
  return (
    <>
      {plan.drawings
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
      {pen && (
        <g transform={`translate(${pen[0].toFixed(1)} ${pen[1].toFixed(1)})`} stroke="var(--color-surface)" strokeWidth={3}>
          <path d="M0 0L9-22L52-65L68-49L25-6Z" fill="var(--color-tomato)" />
          <path d="M0 0L9-22L25-6Z" fill="var(--color-ink)" />
        </g>
      )}
    </>
  );
}
