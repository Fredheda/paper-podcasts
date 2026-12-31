import { useEffect, useRef, useState } from 'react';
import type { PaperMapState } from '../hooks/usePaperMap';
import { formatLeadAuthor } from '../lib/format';
import type { LibraryItem, PaperMap, RelationKind } from '../types';
import { Alert } from './Alert';
import { PaperCover } from './PaperCover';

type Place = { x: number; y: number };

const KINDS: Record<
  RelationKind,
  { key: string; from: string; to: string; badge: string; stroke: string; dash?: string }
> = {
  builds_on: {
    key: 'Builds on',
    from: 'Builds on',
    to: 'Built on by',
    badge: 'bg-bar text-on-bar',
    stroke: 'var(--color-ink)'
  },
  challenges: {
    key: 'Challenges',
    from: 'Challenges',
    to: 'Challenged by',
    badge: 'bg-tomato text-on-tomato',
    stroke: 'var(--color-tomato)'
  },
  alternative: {
    key: 'Another way to the same goal',
    from: 'Another way than',
    to: 'Another way than',
    badge: 'bg-marigold text-on-marigold',
    stroke: 'var(--color-ink)',
    dash: '2 8'
  }
};

/** A slightly bent line, so that it does not hide behind a paper in between. */
function curve(a: Place, b: Place): string {
  const x = (a.x + b.x) / 2 - (b.y - a.y) * 0.12;
  const y = (a.y + b.y) / 2 + (b.x - a.x) * 0.12;
  return `M${a.x} ${a.y}Q${x} ${y} ${b.x} ${b.y}`;
}

type Props = {
  state: PaperMapState;
  library: LibraryItem[];
  /** The first paper of the map is shown when this one is not on it. */
  selectedId: string | undefined;
  isPlaying: (item: LibraryItem) => boolean;
  onSelect: (arxivId: string) => void;
  onTogglePlay: (item: LibraryItem) => void;
  onOpenSummary: (arxivId: string) => void;
};

export function PaperMapView({ state: { map, failed, load }, ...props }: Props): JSX.Element {
  if (failed) {
    return (
      <div className="mt-6">
        <Alert tone="error" message="The map could not be drawn." />
        <button type="button" onClick={() => load(false)} className="soft-btn mt-3 bg-surface">
          Try again
        </button>
      </div>
    );
  }
  if (!map) {
    return (
      <p role="status" className="mt-6 animate-pulse rounded-panel bg-surface px-6 py-24 text-center font-semibold">
        Finding out how your papers relate. After you add papers, this can take a minute or two.
      </p>
    );
  }
  return <LoadedMap map={map} {...props} />;
}

function LoadedMap({
  map: { topics, relations },
  library,
  selectedId,
  isPlaying,
  onSelect,
  onTogglePlay,
  onOpenSummary
}: Omit<Props, 'state'> & { map: PaperMap }): JSX.Element {
  const areaRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [places, setPlaces] = useState<Map<string, Place>>(new Map());

  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const observer = new ResizeObserver(() => {
      const origin = area.getBoundingClientRect();
      const covers = area.querySelectorAll<HTMLElement>('[data-paper]');
      setPlaces(
        new Map(
          Array.from(covers, (cover) => {
            const box = cover.getBoundingClientRect();
            const place = {
              x: box.x - origin.x + box.width / 2,
              y: box.y - origin.y + box.height / 2
            };
            return [cover.dataset.paper ?? '', place];
          })
        )
      );
    });
    observer.observe(area);
    return () => observer.disconnect();
  }, [topics]);

  const labels = new Map(topics.flatMap((topic) => topic.papers.map((paper) => [paper.arxiv_id, paper.label])));
  const selected =
    library.find((item) => item.arxiv_id === selectedId && labels.has(item.arxiv_id)) ??
    library.find((item) => labels.has(item.arxiv_id));
  const id = selected?.arxiv_id;
  const related = relations
    .filter((relation) => relation.source === id || relation.target === id)
    .map(({ source, target, kind, reason }) => ({
      id: source === id ? target : source,
      wording: source === id ? KINDS[kind].from : KINDS[kind].to,
      badge: KINDS[kind].badge,
      reason
    }));
  const near = new Set([id, ...related.map((paper) => paper.id)]);

  function select(arxivId: string): void {
    onSelect(arxivId);
    // On a phone the panel is above the map and may be out of sight.
    if (panelRef.current && panelRef.current.getBoundingClientRect().top < 0) panelRef.current.scrollIntoView();
  }

  return (
    <div className="mt-[18px] grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_324px]">
      {selected && (
        <section
          ref={panelRef}
          aria-label="Selected paper"
          className="scroll-mt-4 rounded-panel bg-surface p-5 lg:sticky lg:top-4 lg:order-last lg:p-6"
        >
          <div className="flex items-center gap-4">
            <PaperCover arxivId={selected.arxiv_id} className="w-21 rounded-2xl" />
            <div className="min-w-0">
              <h2 className="line-clamp-4 text-xl leading-[1.1]">{selected.title}</h2>
              <p className="mt-1.5 text-[13px] text-muted">{formatLeadAuthor(selected.authors)}</p>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            {selected.audio_url && (
              <button type="button" onClick={() => onTogglePlay(selected)} className="soft-btn bg-ink text-on-ink">
                {isPlaying(selected) ? 'Pause' : 'Play'}
              </button>
            )}
            <button type="button" onClick={() => onOpenSummary(selected.arxiv_id)} className="soft-btn">
              Summary
            </button>
          </div>
          <ul className="mt-5 grid gap-5">
            {related.map((paper) => (
              <li key={paper.id}>
                <button
                  type="button"
                  onClick={() => select(paper.id)}
                  className="flex w-full items-start gap-3.5 rounded-cover text-left"
                >
                  <PaperCover arxivId={paper.id} className="w-14 rounded-xl" />
                  <span className="min-w-0">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${paper.badge}`}>
                      {paper.wording}
                    </span>
                    <span className="mt-1 block font-semibold leading-snug">{labels.get(paper.id)}</span>
                    <span className="mt-0.5 block text-sm text-muted">{paper.reason}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!related.length && <p className="text-sm text-muted">No clear relation to your other papers.</p>}
        </section>
      )}

      <div className="min-w-0">
        <div ref={areaRef} className="relative flex flex-wrap gap-4 rounded-panel bg-surface p-4">
          <svg aria-hidden="true" className="absolute inset-0 size-full max-lg:hidden">
            {relations.map(({ source, target, kind }) => {
              const from = places.get(source);
              const to = places.get(target);
              if (!from || !to) return null;
              const highlighted = source === id || target === id;
              return (
                <path
                  key={`${source} ${target}`}
                  d={curve(from, to)}
                  fill="none"
                  stroke={KINDS[kind].stroke}
                  strokeWidth={highlighted ? 4 : 2}
                  strokeDasharray={KINDS[kind].dash}
                  strokeLinecap="round"
                  opacity={highlighted ? 1 : 0.35}
                />
              );
            })}
          </svg>
          {topics.map(({ name, papers }) => (
            <section
              key={name}
              aria-label={name}
              className="grow rounded-card bg-canvas p-4 pb-6 max-lg:basis-full"
              style={{ flexBasis: `${Math.ceil(Math.sqrt(papers.length)) * 9 + 2}rem` }}
            >
              <h3 className="relative z-10 w-fit rounded bg-canvas px-1 font-sans text-[15px] tracking-normal text-muted">{name}</h3>
              <ul className="mt-4 flex flex-wrap justify-around gap-x-2 gap-y-7">
                {papers.map(({ arxiv_id, label }) => (
                  <li key={arxiv_id} className="relative z-10 w-32 max-sm:w-26 lg:even:mt-9">
                    <button
                      type="button"
                      aria-pressed={arxiv_id === id}
                      onClick={() => select(arxiv_id)}
                      className="group flex w-full flex-col items-center gap-2.5 rounded-cover"
                    >
                      <span
                        data-paper={arxiv_id}
                        className="rounded-cover bg-canvas outline-offset-3 outline-ink group-aria-pressed:outline-[3px]"
                      >
                        <PaperCover
                          arxivId={arxiv_id}
                          className={`w-17 rounded-cover ${near.has(arxiv_id) ? '' : 'lg:opacity-45'}`}
                        />
                      </span>
                      <span className="line-clamp-2 rounded bg-canvas px-1 text-[13px] font-semibold leading-tight">
                        {label}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm font-semibold max-lg:hidden">
          {Object.values(KINDS).map(({ key, stroke, dash }) => (
            <li key={key} className="flex items-center gap-2.5">
              <svg aria-hidden="true" width="38" height="6">
                <path d="M3 3H35" stroke={stroke} strokeWidth="4" strokeLinecap="round" strokeDasharray={dash} />
              </svg>
              {key}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
