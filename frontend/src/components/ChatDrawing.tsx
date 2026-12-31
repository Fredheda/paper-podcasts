import { useEffect, useMemo, useState } from 'react';
import { planBoard } from '../lib/board';
import type { ChatDrawing as Drawing } from '../types';
import { BoardDrawings } from './BoardDrawings';

const DRAWING_SPEED = 2; // About as fast as Claude writes the shapes

type Props = {
  drawing: Drawing;
  /** Claude may still add shapes. */
  writing: boolean;
};

/** A drawing in an answer. The pen starts with the first shape and waits when Claude has not written the next one. */
export function ChatDrawing({ drawing: { title, steps }, writing }: Props): JSX.Element {
  const plan = useMemo(() => planBoard({ sections: [title], steps, captions: [] }, true), [title, steps]);
  const end = Math.max(...plan.drawings.map((drawing) => drawing.end));
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [drawnUntil, setDrawnUntil] = useState(0);
  const time = still ? end : drawnUntil;
  const done = time >= end;

  useEffect(() => {
    if (done) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      const passed = ((now - last) / 1000) * DRAWING_SPEED;
      last = now;
      setDrawnUntil((seconds) => Math.min(end, seconds + passed));
      frame = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(frame);
  }, [done, end]);

  return (
    <figure className="min-w-0 max-w-[560px] flex-[1_1_20rem] rounded-cover bg-surface p-2">
      <svg role="img" aria-label={`Drawing: ${title}`} viewBox="-16 0 832 500" className="block w-full font-hand font-semibold">
        <BoardDrawings plan={plan} time={time} still={still || (done && !writing)} />
      </svg>
      {!still && (
        <button type="button" className="soft-btn" onClick={() => setDrawnUntil(0)}>
          Draw again
        </button>
      )}
    </figure>
  );
}
