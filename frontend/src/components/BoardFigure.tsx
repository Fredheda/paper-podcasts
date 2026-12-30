import type { SVGProps } from 'react';
import { clamp, LETTER_WIDTH } from '../lib/board';
import { PICTURES } from '../lib/pictures';
import type { BoardFigure as Figure } from '../types';

const PULSE_SECONDS = 1.6;

type Props = {
  figure: Figure;
  color: string;
  progress: number;
  /** Seconds since it was drawn, for what keeps moving. */
  age: number;
};

type FigureProps<Shape extends Figure['shape']> = Omit<Props, 'figure'> & {
  figure: Extract<Figure, { shape: Shape }>;
};

/** One size for labels that stand next to each other, so that the longest fits `width`. */
function sizeFor(labels: string[], width: number, wanted: number): number {
  const longest = Math.max(1, ...labels.map((label) => label.length));
  return Math.min(wanted, width / (longest * LETTER_WIDTH));
}

function Words({ text, size, ...rest }: { text: string; size: number } & SVGProps<SVGTextElement>): JSX.Element {
  return (
    <text
      fontSize={size}
      textAnchor="middle"
      stroke="var(--color-surface)"
      strokeWidth={size / 4}
      paintOrder="stroke"
      {...rest}
    >
      {text}
    </text>
  );
}

/** Never on the page: only for measuring paths. */
const ruler = document.createElement('div');
ruler.innerHTML = '<svg><path /></svg>';

/** Whether a path ends about where it began. The tint of an open one would end in an edge that nobody drew. */
function isClosed(d: string): boolean {
  const path = ruler.querySelector('path')!;
  path.setAttribute('d', d);
  const length = path.getTotalLength();
  if (length === 0) return false; // Browsers throw when asked for a point on a path they cannot read.
  const [from, to] = [path.getPointAtLength(0), path.getPointAtLength(length)];
  return Math.hypot(to.x - from.x, to.y - from.y) < length * 0.15;
}

/** Outlines that a pen draws, and a tint that fades in after them. */
function Outlines({ figure, color, progress }: FigureProps<'picture' | 'sketch'>): JSX.Element {
  const { x, y, size } = figure;
  const nodes =
    figure.shape === 'picture'
      ? (PICTURES.get(figure.name) ?? [])
      : figure.paths.map((d): [string, Record<string, string>] => ['path', { d }]);
  const units = figure.shape === 'picture' ? 24 : 100;
  const tinted = nodes.map(([tag, { d }]) => (tag === 'path' ? isClosed(`${d}`) : !['line', 'polyline'].includes(tag)));

  return (
    <g
      transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / units})`}
      stroke={tinted.includes(true) ? 'var(--color-ink)' : color}
      strokeWidth={(5 * units) / size}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {nodes.map(([Tag, attributes], index) => {
        const drawn = clamp(progress * nodes.length - index, 0, 1);
        const Element = Tag as 'path';
        return (
          drawn > 0 && (
            <Element
              key={index}
              {...attributes}
              fill={tinted[index] ? color : 'none'}
              fillOpacity={0.3 * Math.max(0, progress * 2 - 1)}
              // Browsers measure a line only roughly, so a finished one has no dashes.
              {...(drawn < 1 && { pathLength: 1, strokeDasharray: '1 1.1', strokeDashoffset: 1 - drawn })}
            />
          )
        );
      })}
    </g>
  );
}

function Chart({ figure, color, progress }: FigureProps<'chart'>): JSX.Element {
  const { x, y, width, height, kind, labels, values, unit, highlight } = figure;
  const top = y + 34;
  const bottom = y + height - 34;
  const slot = width / values.length;
  const grown = 1 - (1 - progress) ** 3;
  const written = values.map((value) => `${value}${unit}`);
  const valueSize = sizeFor(written, slot * 0.95, 34);
  const labelSize = sizeFor(labels, slot * 0.95, 24);
  const heightOf = (value: number): number => (value / Math.max(...values)) * (bottom - top) * grown;
  const middleOf = (index: number): number => x + slot * (index + 0.5);
  const colorOf = (index: number): string => (highlight === null || highlight === index ? color : 'var(--color-muted)');

  return (
    <g>
      <line x1={x} x2={x + width} y1={bottom} y2={bottom} stroke="var(--color-ink)" strokeWidth={5} strokeLinecap="round" />
      {kind === 'line' && (
        <polyline
          points={values.map((value, index) => `${middleOf(index)},${bottom - heightOf(value)}`).join(' ')}
          fill="none"
          stroke={color}
          strokeWidth={7}
          strokeLinejoin="round"
        />
      )}
      {values.map((value, index) => {
        const height = heightOf(value);
        return (
          <g key={index} fill={colorOf(index)}>
            {kind === 'bars' ? (
              <rect x={middleOf(index) - slot * 0.36} y={bottom - height} width={slot * 0.72} height={height} rx={6} fillOpacity={0.8} />
            ) : (
              <circle cx={middleOf(index)} cy={bottom - height} r={9} />
            )}
            <Words
              x={middleOf(index)}
              y={bottom - height - 14}
              size={valueSize}
              text={written[index]}
              opacity={progress}
            />
            <Words x={middleOf(index)} y={bottom + 28} size={labelSize} text={labels[index]} fill="var(--color-ink)" />
          </g>
        );
      })}
    </g>
  );
}

function Heatmap({ figure, color, progress, age }: FigureProps<'heatmap'>): JSX.Element {
  const { x, y, width, height, rows, columns, values, highlight } = figure;
  const nameWidth = Math.min(120, width * 0.28);
  const nameHeight = 30;
  const cell = { width: (width - nameWidth) / columns.length, height: (height - nameHeight) / rows.length };
  const rowSize = sizeFor(rows, nameWidth - 12, 24);
  const columnSize = sizeFor(columns, cell.width * 0.95, 24);
  const left = x + nameWidth;
  const top = y + nameHeight;

  return (
    <g fill="var(--color-ink)">
      {columns.map((name, column) => (
        <Words key={column} x={left + cell.width * (column + 0.5)} y={y + 20} size={columnSize} text={name} />
      ))}
      {rows.map((name, row) => (
        <g key={row}>
          <Words x={x + nameWidth / 2 - 4} y={top + cell.height * (row + 0.5) + 8} size={rowSize} text={name} />
          {values[row].map((value, column) => {
            const shown = clamp(progress * 2 - (row + column) / (rows.length + columns.length), 0, 1);
            return (
              <rect
                key={column}
                x={left + cell.width * column + 2}
                y={top + cell.height * row + 2}
                width={cell.width - 4}
                height={cell.height - 4}
                rx={6}
                fill={color}
                opacity={shown * (0.07 + 0.88 * value)}
              />
            );
          })}
        </g>
      ))}
      {highlight && highlight[0] in rows && highlight[1] in columns && progress === 1 && (
        <rect
          x={left + cell.width * highlight[1] - 3}
          y={top + cell.height * highlight[0] - 3}
          width={cell.width + 6}
          height={cell.height + 6}
          rx={9}
          fill="none"
          stroke="var(--color-board-gold)"
          strokeWidth={7 + 2 * Math.sin(age * 4)}
        />
      )}
    </g>
  );
}

function Network({ figure, color, progress, age }: FigureProps<'network'>): JSX.Element {
  const { x, y, width, height, layers, labels } = figure;
  const nodesHeight = labels.length ? height - 34 : height;
  const radius = Math.min(24, (nodesHeight / Math.max(...layers)) * 0.36);
  const layerX = (layer: number): number => x + radius + ((width - 2 * radius) * layer) / (layers.length - 1);
  const nodeY = (layer: number, node: number): number => y + (nodesHeight * (node + 0.5)) / layers[layer];
  const labelSize = sizeFor(labels, (width / layers.length) * 0.95, 24);
  const reached = progress * layers.length;
  const pulse = (age / PULSE_SECONDS) % 1;

  return (
    <g>
      {layers.slice(1).map((count, before) =>
        Array.from({ length: layers[before] * count }, (_, link) => {
          const from = { x: layerX(before), y: nodeY(before, link % layers[before]) };
          const to = { x: layerX(before + 1), y: nodeY(before + 1, Math.floor(link / layers[before])) };
          const drawn = clamp(reached - before - 0.5, 0, 1);
          return (
            <g key={`${before}-${link}`}>
              <line
                x1={from.x}
                y1={from.y}
                x2={from.x + (to.x - from.x) * drawn}
                y2={from.y + (to.y - from.y) * drawn}
                stroke={color}
                strokeWidth={2.5}
                opacity={0.45}
              />
              {age > 0 && (link + before) % 3 === 0 && (
                <circle cx={from.x + (to.x - from.x) * pulse} cy={from.y + (to.y - from.y) * pulse} r={5} fill="var(--color-board-gold)" />
              )}
            </g>
          );
        })
      )}
      {layers.map((count, layer) => (
        <g key={layer} opacity={clamp(reached - layer, 0, 1)}>
          {Array.from({ length: count }, (_, node) => (
            <g key={node} stroke="var(--color-ink)" strokeWidth={4}>
              <circle cx={layerX(layer)} cy={nodeY(layer, node)} r={radius} fill="var(--color-surface)" />
              <circle cx={layerX(layer)} cy={nodeY(layer, node)} r={radius} fill={color} fillOpacity={0.3} />
            </g>
          ))}
          {labels[layer] && (
            <Words x={layerX(layer)} y={y + height - 6} size={labelSize} text={labels[layer]} fill="var(--color-ink)" />
          )}
        </g>
      ))}
    </g>
  );
}

export function BoardFigure({ figure, ...rest }: Props): JSX.Element {
  switch (figure.shape) {
    case 'picture':
    case 'sketch':
      return <Outlines figure={figure} {...rest} />;
    case 'chart':
      return <Chart figure={figure} {...rest} />;
    case 'heatmap':
      return <Heatmap figure={figure} {...rest} />;
    case 'network':
      return <Network figure={figure} {...rest} />;
  }
}
