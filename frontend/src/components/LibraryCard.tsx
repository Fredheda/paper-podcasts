import { MAX_CHAT_PAPERS } from '../lib/constants';
import { formatLeadAuthor, formatStage } from '../lib/format';
import type { LibraryItem } from '../types';
import { Icon } from './Icon';
import { PaperCover } from './PaperCover';

type Props = {
  item: LibraryItem;
  playing: boolean;
  inChat: boolean;
  chatLimitReached: boolean;
  onOpen: () => void;
  onTogglePlay: () => void;
  onToggleChat: () => void;
};

function badgeLabel(item: LibraryItem): string {
  if (item.status !== 'completed') return formatStage(item.status);
  return item.listen_status === 'listened' ? 'Listened' : 'New';
}

export function LibraryCard({
  item,
  playing,
  inChat,
  chatLimitReached,
  onOpen,
  onTogglePlay,
  onToggleChat
}: Props): JSX.Element {
  const completed = item.status === 'completed';

  return (
    <article className="relative flex min-w-0 flex-col gap-3">
      <div className="relative">
        <PaperCover arxivId={item.arxiv_id} className={`w-full rounded-row ${completed ? '' : 'opacity-45'}`} />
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
            <Icon name={playing ? 'pause' : 'play'} className="size-5.5" />
          </button>
        )}
      </div>
      <div className="flex items-start gap-1.5">
        <div className="min-w-0 flex-1">
          <h2 className="font-sans font-semibold tracking-normal leading-snug">
            {/* The ::after makes the whole card open the summary. */}
            <button type="button" onClick={onOpen} className="line-clamp-2 text-left after:absolute after:inset-0 after:rounded-row">
              {item.title}
            </button>
          </h2>
          <p className="mt-1 text-[13px] text-muted">{formatLeadAuthor(item.authors)}</p>
        </div>
        {completed && (
          <span
            className={`relative z-10 -mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-full ${
              inChat ? 'bg-ink text-on-ink' : 'text-muted'
            } ${!inChat && chatLimitReached ? 'opacity-40' : ''}`}
          >
            <input
              type="checkbox"
              aria-label="Add to chat"
              title={
                inChat
                  ? 'Remove from chat'
                  : chatLimitReached
                  ? `Chat limit is ${MAX_CHAT_PAPERS} papers`
                  : 'Add to chat'
              }
              checked={inChat}
              disabled={!inChat && chatLimitReached}
              onChange={onToggleChat}
              className="absolute inset-0 cursor-pointer appearance-none rounded-full disabled:cursor-not-allowed"
            />
            <Icon name={inChat ? 'check' : 'chat'} className="pointer-events-none size-4.5" />
          </span>
        )}
      </div>
    </article>
  );
}
