import type { Board, BoardFigure, BoardStep, Point } from '../types';
import { PICTURES } from './pictures';

// Everything on the whiteboard is a function of the audio position, so pausing,
// seeking and changing the speed need no extra code.

const SECTION = { width: 800, height: 500 };
const GAP = 70;
const CAMERA_SECONDS = 1.2;
const PEN_SECONDS = 0.3;
const RING_SECONDS = 3;
const FIGURE_SECONDS = 1.4;
const FONT_SIZE = { small: 26, medium: 36, large: 50, title: 44 };
export const LETTER_WIDTH = 0.54; // of the font size

type View = [x: number, y: number, width: number, height: number];
type Label = { x: number; y: number; text: string; size: number };

export type Drawing = {
  color: BoardStep['color'];
  strokes: Point[][];
  label: Label | null;
  /** Placed at `left` and `top`, the corner of its section. */
  figure: (BoardFigure & { left: number; top: number }) | null;
  /** Dots keep running along the first stroke. */
  flow: boolean;
  start: number;
  end: number;
  /** A ring points at something and then fades. */
  ring: boolean;
};

export type BoardPlan = {
  drawings: Drawing[];
  shots: { start: number; view: View }[];
  /** In the order in which they are spoken. */
  parts: { title: string; start: number; end: number }[];
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, share: number): number => from + (to - from) * share;

/** The same small wobble on every render, so lines look drawn by hand. */
function wobble(seed: number): number {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return (value - Math.floor(value) - 0.5) * 2.4;
}

function handDrawn(corners: Point[]): Point[] {
  const points: Point[] = [corners[0]];
  corners.slice(1).forEach(([toX, toY], index) => {
    const [fromX, fromY] = corners[index];
    const parts = Math.max(1, Math.round(Math.hypot(toX - fromX, toY - fromY) / 24));
    for (let part = 1; part <= parts; part += 1) {
      const x = mix(fromX, toX, part / parts);
      const y = mix(fromY, toY, part / parts);
      points.push([x + wobble(x + y * 3), y + wobble(y + x * 7)]);
    }
  });
  return points;
}

function ellipse(x: number, y: number, rx: number, ry: number): Point[] {
  return Array.from({ length: 38 }, (_, index) => {
    const angle = -2 + (index / 35) * 2 * Math.PI;
    return [x + Math.cos(angle) * rx + wobble(x + index), y + Math.sin(angle) * ry + wobble(y + index * 5)];
  });
}

function bow([from, to]: Point[], bend: number): Point[] {
  return Array.from({ length: 23 }, (_, index) => {
    const share = index / 22;
    return [mix(from[0], to[0], share), mix(from[1], to[1], share) - 4 * bend * share * (1 - share)];
  });
}

function arrowHead(line: Point[]): Point[] {
  const [x, y] = line[line.length - 1];
  const [beforeX, beforeY] = line[Math.max(0, line.length - 3)];
  const angle = Math.atan2(y - beforeY, x - beforeX);
  const side = (turn: number): Point => [x - 22 * Math.cos(angle + turn), y - 22 * Math.sin(angle + turn)];
  return [side(0.5), [x, y], side(-0.5)];
}

function strokesOf(step: Exclude<BoardStep, BoardFigure>): Point[][] {
  switch (step.shape) {
    case 'text':
      return [];
    case 'line':
    case 'arrow': {
      const line = step.points.length === 2 && step.bend ? bow(step.points, step.bend) : handDrawn(step.points);
      return step.shape === 'arrow' ? [line, arrowHead(line)] : [line];
    }
    case 'ellipse':
    case 'point':
      return [ellipse(step.x, step.y, step.rx, step.ry)];
    case 'box': {
      const { x, y, width, height } = step;
      const right = x + width;
      const bottom = y + height;
      const outline = handDrawn([[x, bottom], [x, y], [right, y], [right, bottom], [x, bottom]]);
      if (!step.filled) return [outline];
      const hatch: Point[][] = [];
      for (let offset = 18; offset < width + height; offset += 18) {
        hatch.push([
          [x + Math.max(0, offset - height), y + Math.min(offset, height)],
          [x + Math.min(offset, width), y + Math.max(0, offset - width)]
        ]);
      }
      return [outline, ...hatch];
    }
  }
}

function isFigure(step: BoardStep): step is BoardStep & BoardFigure {
  return ['picture', 'sketch', 'chart', 'heatmap', 'network'].includes(step.shape);
}

/** Where the pen moves while it draws a figure: down over its area, left to right and back. */
function scribble(figure: BoardFigure): Point[] {
  const area =
    'size' in figure
      ? { x: figure.x - figure.size / 2, y: figure.y - figure.size / 2, width: figure.size, height: figure.size }
      : figure;
  return Array.from({ length: 9 }, (_, index) => [
    area.x + area.width * (index % 2 ? 0.85 : 0.15),
    area.y + (area.height * index) / 8
  ]);
}

/** The words that belong to a shape, inside it or under it. */
function labelOf(step: BoardStep): Label | null {
  if (step.shape === 'text') return fitLabel(step.x, step.y, step.text, FONT_SIZE[step.size]);
  if (!('label' in step) || !step.label) return null;
  if (step.shape === 'ellipse') return fitLabel(step.x, step.y, step.label, 30, step.rx * 1.7);
  if (step.shape === 'box') {
    return fitLabel(step.x + step.width / 2, step.y + step.height / 2, step.label, 30, step.width - 16);
  }
  if ('size' in step) return fitLabel(step.x, step.y + step.size / 2 + 20, step.label, FONT_SIZE.small);
  return null;
}

/** Keeps the whole text inside its section, whatever position was asked for. */
function fitLabel(x: number, y: number, text: string, wanted: number, width = SECTION.width): Label {
  const size = Math.min(wanted, width / (text.length * LETTER_WIDTH));
  const half = (text.length * size * LETTER_WIDTH) / 2;
  return { x: clamp(x, half, SECTION.width - half), y: y + size * 0.34, text, size };
}

export function planBoard({ sections, steps, captions }: Board): BoardPlan {
  const columns = sections.length > 4 ? 3 : Math.min(2, sections.length);
  const rows = Math.ceil(sections.length / columns);
  const origin = (section: number): Point => [
    (section % columns) * (SECTION.width + GAP),
    Math.floor(section / columns) * (SECTION.height + GAP)
  ];
  const wholeBoard: View = [
    -GAP / 2,
    -GAP / 2,
    columns * (SECTION.width + GAP),
    rows * (SECTION.height + GAP)
  ];
  const closeUp = (section: number): View => {
    const [x, y] = origin(section);
    return [x - GAP / 4, y - GAP / 4, SECTION.width + GAP / 2, SECTION.height + GAP / 2];
  };

  const drawings: Drawing[] = [];
  const shots: BoardPlan['shots'] = [];
  const parts: BoardPlan['parts'] = [];
  const begun = new Set<number>();
  let current = steps[0].section;
  let previous = { start: -1, end: 0 };

  function draw(
    { color, section, start: cue }: Pick<BoardStep, 'color' | 'section' | 'start'>,
    part: Partial<Pick<Drawing, 'strokes' | 'label' | 'ring' | 'flow'>> & { figure?: BoardFigure }
  ): void {
    const [left, top] = origin(section);
    const { strokes = [], label = null, figure = null, ring = false, flow = false } = part;
    const amount = label ? label.text.length / 20 : strokes.flat().length / 40;
    // Shapes that share a cue follow each other instead of appearing at once.
    const start = Math.max(cue, previous.start + 0.3);
    const end = start + (figure ? FIGURE_SECONDS : clamp(amount, 0.4, 1.6));
    drawings.push({
      color,
      strokes: strokes.map((stroke) => stroke.map(([x, y]) => [x + left, y + top])),
      label: label && { ...label, x: label.x + left, y: label.y + top },
      figure: figure && { ...figure, left, top },
      flow,
      start,
      end,
      ring
    });
    previous = { start, end };
  }

  for (const step of steps) {
    if (step.shape === 'picture' && !PICTURES[step.name]) continue;
    const ring = step.shape === 'point';
    if (!ring) current = step.section;
    if (!begun.has(step.section)) {
      begun.add(step.section);
      const title = sections[step.section];
      const sentence = captions.findLast(([word]) => word.start <= step.start);
      const start = sentence?.[0].start ?? step.start;
      const before = parts.at(-1);
      if (before) before.end = start;
      parts.push({ title, start, end: start });
      const half = (title.length * FONT_SIZE.title * LETTER_WIDTH) / 2;
      draw(step, { label: fitLabel(half, 40, title, FONT_SIZE.title) });
    }
    const view = step.section === current ? closeUp(current) : wholeBoard;
    if (shots.at(-1)?.view.join() !== view.join()) shots.push({ start: step.start, view });
    if (isFigure(step)) draw(step, { figure: step, strokes: [scribble(step)] });
    else if (step.shape !== 'text') {
      draw(step, { strokes: strokesOf(step), ring, flow: 'flow' in step && step.flow });
    }
    const label = labelOf(step);
    if (label) draw(step, { label });
  }
  shots.push({ start: previous.end + 2, view: wholeBoard });

  parts[parts.length - 1].end = Math.max(previous.end, captions.at(-1)?.at(-1)?.start ?? 0);

  return { drawings, shots, parts };
}

export function progressOf({ start, end }: { start: number; end: number }, time: number): number {
  return end > start ? clamp((time - start) / (end - start), 0, 1) : Number(time >= start);
}

export function opacityOf(drawing: Drawing, time: number): number {
  return drawing.ring ? 1 - clamp(time - drawing.end - RING_SECONDS, 0, 1) : 1;
}

/** The first `progress` of the strokes, as if they were one long line. */
export function drawnPart(strokes: Point[][], progress: number): Point[][] {
  let left = progress * strokes.reduce((total, stroke) => total + stroke.length - 1, 0);
  const drawn: Point[][] = [];
  for (const stroke of strokes) {
    if (left <= 0) break;
    const whole = Math.min(Math.floor(left), stroke.length - 1);
    const part = stroke.slice(0, whole + 1);
    if (whole < stroke.length - 1) {
      const [from, to] = [stroke[whole], stroke[whole + 1]];
      part.push([mix(from[0], to[0], left - whole), mix(from[1], to[1], left - whole)]);
    }
    drawn.push(part);
    left -= stroke.length - 1;
  }
  return drawn;
}

export function pointAlong(stroke: Point[], share: number): Point {
  return drawnPart([stroke], Math.max(share, 0.001))[0].at(-1) ?? stroke[0];
}

/** Whether it keeps moving after it is drawn. */
export function moves({ flow, figure }: Drawing): boolean {
  return flow || figure?.shape === 'network' || figure?.shape === 'heatmap';
}

function tipOf({ strokes, label }: Drawing, progress: number): Point {
  if (label) {
    const width = label.text.length * label.size * LETTER_WIDTH;
    return [label.x + (progress - 0.5) * width, label.y];
  }
  return drawnPart(strokes, Math.max(progress, 0.001)).at(-1)?.at(-1) ?? strokes[0][0];
}

/** Where the pen is: on the newest line, or resting where that one ended. */
export function penAt({ drawings }: BoardPlan, time: number): Point | null {
  const index = drawings.findLastIndex((drawing) => drawing.start <= time);
  if (index < 0) return null;
  const tip = tipOf(drawings[index], progressOf(drawings[index], time));
  if (index === 0) return tip;
  const before = tipOf(drawings[index - 1], progressOf(drawings[index - 1], drawings[index].start));
  const share = clamp((time - drawings[index].start) / PEN_SECONDS, 0, 1);
  return [mix(before[0], tip[0], share), mix(before[1], tip[1], share)];
}

export function viewAt({ shots }: BoardPlan, time: number, still: boolean): View {
  const index = Math.max(0, shots.findLastIndex((shot) => shot.start <= time));
  const { start, view } = shots[index];
  if (index === 0 || still) return view;
  const share = clamp((time - start) / CAMERA_SECONDS, 0, 1);
  const eased = share * share * (3 - 2 * share);
  return view.map((value, side) => mix(shots[index - 1].view[side], value, eased)) as View;
}
