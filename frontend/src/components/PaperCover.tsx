import { coverFor, type CoverMotif, type CoverPalette } from '../lib/cover';

const RAY_ANGLES = Array.from({ length: 16 }, (_, index) => (index * Math.PI) / 8);
const GRID = [22, 50, 78];

function Motif({ motif, palette }: { motif: CoverMotif; palette: CoverPalette }): JSX.Element {
  const { base, soft, deep } = palette;
  switch (motif) {
    case 'rays':
      return (
        <>
          <circle cx="50" cy="50" r="34" fill={soft} />
          {RAY_ANGLES.map((angle) => (
            <line
              key={angle}
              x1="50"
              y1="50"
              x2={50 + 48 * Math.cos(angle)}
              y2={50 + 48 * Math.sin(angle)}
              stroke={deep}
              strokeWidth="1.6"
            />
          ))}
          <circle cx="50" cy="50" r="11" fill={deep} />
        </>
      );
    case 'ring':
      return (
        <>
          <rect x="14" y="18" width="46" height="46" fill={soft} />
          <circle cx="62" cy="62" r="24" fill={deep} />
          <circle cx="62" cy="62" r="13" fill={base} />
        </>
      );
    case 'dots':
      return (
        <>
          {GRID.flatMap((cx, column) =>
            GRID.map((cy, row) => (
              <circle
                key={`${cx}-${cy}`}
                cx={cx}
                cy={cy}
                r={(column + row) % 2 ? 11 : 7}
                fill={column === row ? deep : soft}
              />
            ))
          )}
        </>
      );
    case 'waves':
      return (
        <>
          <path d="M0 72 Q25 40 50 72 T100 72 V100 H0Z" fill={soft} />
          <path d="M0 50 Q25 18 50 50 T100 50" fill="none" stroke={soft} strokeWidth="5" />
          <circle cx="74" cy="22" r="10" fill={deep} />
        </>
      );
    case 'blocks':
      return (
        <>
          <rect x="12" y="12" width="16" height="76" fill={deep} />
          <rect x="36" y="12" width="52" height="16" fill={deep} />
          <rect x="36" y="36" width="52" height="52" fill={soft} />
        </>
      );
    case 'peak':
      return (
        <>
          <path d="M20 80 L50 18 L80 80Z" fill={soft} />
          <circle cx="50" cy="60" r="12" fill={deep} />
        </>
      );
    case 'bars':
      return (
        <>
          {[8, 14, 24, 40].map((height, index) => (
            <rect key={height} x={14 + index * 15} y={84 - height} width="11" height={height} fill={soft} />
          ))}
          <rect x="74" y="16" width="11" height="68" fill={deep} />
        </>
      );
    case 'overlap':
      return (
        <>
          <circle cx="38" cy="50" r="26" fill={soft} />
          <circle cx="62" cy="50" r="26" fill="none" stroke={deep} strokeWidth="4" />
        </>
      );
    case 'steps':
      return (
        <>
          {[20, 40, 60, 80].map((cx, index) => (
            <circle key={cx} cx={cx} cy={74 - index * 16} r="12" fill={index % 2 ? deep : soft} />
          ))}
        </>
      );
  }
}

/** Decorative artwork drawn from the arXiv ID. The caller sets the size and corners. */
export function PaperCover({ arxivId, className = '' }: { arxivId: string; className?: string }): JSX.Element {
  const { palette, motif, quarterTurns } = coverFor(arxivId);
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      className={`block aspect-square shrink-0 ${className}`}
      style={{ background: palette.base }}
    >
      <g transform={`rotate(${quarterTurns * 90} 50 50)`}>
        <Motif motif={motif} palette={palette} />
      </g>
    </svg>
  );
}
