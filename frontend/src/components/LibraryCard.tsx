import { MAX_CHAT_PAPERS } from '../lib/constants';
import { formatLeadAuthor, formatStage } from '../lib/format';
import type { LibraryItem } from '../types';
import { PaperCover } from './PaperCover';
import { PlayerIcon } from './PlayerIcon';

type Props = {
  item: LibraryItem;
  /** This paper is the one in the panel at the top of the Library. */
  showing: boolean;
  playing: boolean;
  inChat: boolean;
  chatLimitReached: boolean;
  onShow: () => void;
  onTogglePlay: () => void;
  onToggleChat: () => void;
};

function badgeLabel(item: LibraryItem): string {
  if (item.status !== 'completed') return formatStage(item.status);
  return item.listen_status === 'listened' ? 'Listened' : 'New';
}

export function LibraryCard({
  item,
  showing,
  playing,
  inChat,
  chatLimitReached,
  onShow,
  onTogglePlay,
  onToggleChat
}: Props): JSX.Element {
  const completed = item.status === 'completed';

  return (
    <article className="relative flex min-w-0 flex-col gap-3">
      <div className="relative">
        <PaperCover arxivId={item.arxiv_id} className={`w-full rounded-row ${completed ? '' : 'opacity-45'}`} />
        {showing && <div className="absolute inset-0 rounded-row outline-[3px] outline-offset-3 outline-ink" />}
        <span className="absolute left-3 top-3 rounded-full bg-surface px-3 py-1.5 text-[13px] font-semibold leading-none text-ink">
          {badgeLabel(item)}
        </span>
        {item.audio_url && (
          <button
            type="button"
            aria-label={`${playing ? 'Pause' : 'Play'} ${item.title}`}
            onClick={onTogglePlay}
            className="absolute bottom-3 right-3 z-10 grid h-[52px] w-[52px] place-items-center rounded-full bg-surface text-ink"
          >
            <PlayerIcon name={playing ? 'pause' : 'play'} className="size-5.5" />
          </button>
        )}
      </div>
      <div>
        <h2 className="font-sans font-semibold leading-snug tracking-normal">
          {/* The ::after makes the whole card show the paper in the panel. */}
          <button
            type="button"
            aria-pressed={showing}
            onClick={onShow}
            className="line-clamp-2 text-left after:absolute after:inset-0 after:rounded-row"
          >
            {item.title}
          </button>
        </h2>
        <p className="mt-1 text-[13px] text-muted">{formatLeadAuthor(item.authors)}</p>
        {completed && (
          <label
            className={`relative z-10 mt-2 inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-[13px] font-semibold outline-offset-2 outline-ink has-disabled:cursor-not-allowed has-disabled:opacity-50 has-[:focus-visible]:outline-2 ${
              inChat ? 'bg-ink text-on-ink' : 'bg-surface'
            }`}
            title={!inChat && chatLimitReached ? `Chat limit is ${MAX_CHAT_PAPERS} papers` : undefined}
          >
            <input
              type="checkbox"
              checked={inChat}
              disabled={!inChat && chatLimitReached}
              onChange={onToggleChat}
              className="absolute inset-0 cursor-[inherit] appearance-none outline-none"
            />
            {inChat ? 'In chat' : 'Add to chat'}
          </label>
        )}
      </div>
    </article>
  );
}
