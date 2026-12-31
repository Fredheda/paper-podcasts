import type { Board, BoardFigure, BoardStep, Point } from '../types';

// Everything on the whiteboard is a function of the time, which is the audio
// position, so pausing, seeking and changing the speed need no extra code.

const SECTION = { width: 800, height: 500 };
const GAP = 70;
const CAMERA_SECONDS = 1.2;
const PEN_SECONDS = 0.3;
/** Drawings that share a cue follow each other this fast. */
const NEXT_SECONDS = 0.3;
/** The drawing comes before the words, as when a person draws and then explains. */
const LEAD_SECONDS = 1.2;
const MAX_LEAD_SECONDS = 3;
const RING_SECONDS = 3;
const DOT_DISTANCE = 110;
const DOT_SPEED = 110; // per second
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

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, share: number): number => from + (to - from) * share;

/** The same small wobble on every render, so lines look drawn by hand. */
function wobble(seed: number): number {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return (value - Math.floor(value) - 0.5) * 2.4;
}

function lengthOf(line: Point[]): number {
  return line.slice(1).reduce((total, [x, y], index) => total + Math.hypot(x - line[index][0], y - line[index][1]), 0);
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
  const size = Math.min(22, lengthOf(line) / 3);
  const side = (turn: number): Point => [x - size * Math.cos(angle + turn), y - size * Math.sin(angle + turn)];
  return [side(0.5), [x, y], side(-0.5)];
}

/** `shift` leads from the step's section to the one that a line ends in. */
function strokesOf(step: Exclude<BoardStep, BoardFigure>, shift: Point): Point[][] {
  switch (step.shape) {
    case 'text':
      return [];
    case 'line':
    case 'arrow': {
      const [lastX, lastY] = step.points[step.points.length - 1];
      const points: Point[] = [...step.points.slice(0, -1), [lastX + shift[0], lastY + shift[1]]];
      const line = points.length === 2 && step.bend ? bow(points, step.bend) : handDrawn(points);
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

/** The smallest view that shows both. */
function around(one: View, other: View): View {
  const [left, top] = [Math.min(one[0], other[0]), Math.min(one[1], other[1])];
  const right = Math.max(one[0] + one[2], other[0] + other[2]);
  const bottom = Math.max(one[1] + one[3], other[1] + other[3]);
  return [left, top, right - left, bottom - top];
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
  if (step.shape === 'ellipse') return fitLabel(step.x, step.y, step.label, 30, step.rx * 1.5);
  if (step.shape === 'box') {
    return fitLabel(step.x + step.width / 2, step.y + step.height / 2, step.label, 30, step.width * 0.8);
  }
  if ('size' in step) return fitLabel(step.x, step.y + step.size / 2 + 20, step.label, FONT_SIZE.small);
  return null;
}

/** Keeps the text inside the left and right edge of its section. */
function fitLabel(x: number, y: number, text: string, wanted: number, width = SECTION.width): Label {
  const size = Math.min(wanted, width / (text.length * LETTER_WIDTH));
  const half = (text.length * size * LETTER_WIDTH) / 2;
  return { x: clamp(x, half, SECTION.width - half), y: y + size * 0.34, text, size };
}

/** With `oneByOne`, each drawing waits until the one before is finished. */
export function planBoard({ sections, steps, captions }: Board, oneByOne = false): BoardPlan {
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
    { color, section }: Pick<BoardStep, 'color' | 'section'>,
    cue: number,
    part: Partial<Pick<Drawing, 'strokes' | 'label' | 'ring' | 'flow'>> & { figure?: BoardFigure }
  ): void {
    const [left, top] = origin(section);
    const { strokes = [], label = null, figure = null, ring = false, flow = false } = part;
    const amount = label ? label.text.length / 20 : strokes.flat().length / 40;
    const start = Math.max(cue, oneByOne ? previous.end : previous.start + NEXT_SECONDS);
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

  let cue = 0;
  for (const step of steps) {
    const together = steps.filter((other) => other.start === step.start);
    const labels = together.filter((other) => other.shape !== 'text' && labelOf(other)).length;
    const titles = Number(together.some((other) => !begun.has(other.section)));
    const others = together.length + labels + titles - 1;
    cue = Math.max(cue, step.start - Math.min(LEAD_SECONDS + others * NEXT_SECONDS, MAX_LEAD_SECONDS));
    const shotStart = Math.max(cue, previous.start + NEXT_SECONDS);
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
      draw(step, cue, { label: fitLabel(half, 40, title, FONT_SIZE.title) });
    }
    const target = 'to_section' in step ? (step.to_section ?? step.section) : step.section;
    const view =
      step.section !== current ? wholeBoard : target === current ? closeUp(current) : around(closeUp(current), closeUp(target));
    if (shots.at(-1)?.view.join() !== view.join()) shots.push({ start: shotStart, view });
    if (isFigure(step)) draw(step, cue, { figure: step, strokes: [scribble(step)] });
    else if (step.shape !== 'text') {
      const [fromX, fromY] = origin(step.section);
      const [toX, toY] = origin(target);
      draw(step, cue, { strokes: strokesOf(step, [toX - fromX, toY - fromY]), ring, flow: 'flow' in step && step.flow });
    }
    const label = labelOf(step);
    if (label) draw(step, cue, { label });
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

function endOf(strokes: Point[][], progress: number): Point {
  return drawnPart(strokes, Math.max(progress, 0.001)).at(-1)?.at(-1) ?? strokes[0][0];
}

/** Dots that run along a line, far apart and never on its arrow head. */
export function dotsAlong(line: Point[], age: number): Point[] {
  const length = lengthOf(line);
  const count = clamp(Math.round(length / DOT_DISTANCE), 1, 8);
  const reach = 1 - Math.min(34 / length, 0.5);
  return Array.from({ length: count }, (_, index) =>
    endOf([line], (((age * DOT_SPEED) / length + index / count) % 1) * reach)
  );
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
  return endOf(strokes, progress);
}

/** Where the pen is: on the newest line, or on its way to where the next one starts. */
export function penAt({ drawings }: BoardPlan, time: number): Point | null {
  const index = drawings.findLastIndex((drawing) => drawing.start <= time);
  if (index < 0) return null;
  const tip = tipOf(drawings[index], progressOf(drawings[index], time));
  const next = drawings.at(index + 1);
  if (!next) return tip;
  const share = clamp((time - next.start) / PEN_SECONDS + 1, 0, 1);
  const target = tipOf(next, 0);
  return [mix(tip[0], target[0], share), mix(tip[1], target[1], share)];
}

export function viewAt({ shots }: BoardPlan, time: number, still: boolean): View {
  return shown(shots, Math.max(0, shots.findLastIndex((shot) => shot.start <= time)), time, still);
}

/** Moves on from wherever the view was when the shot started, also in the middle of a move. */
function shown(shots: BoardPlan['shots'], index: number, time: number, still: boolean): View {
  const { start, view } = shots[index];
  const share = clamp((time - start) / CAMERA_SECONDS, 0, 1);
  if (index === 0 || still || share === 1) return view;
  const before = shown(shots, index - 1, start, still);
  const eased = share * share * (3 - 2 * share);
  return view.map((value, side) => mix(before[side], value, eased)) as View;
}
