import { API_BASE_URL } from '../api';
import { MAX_CHAT_PAPERS } from '../lib/constants';
import { formatAuthors, formatDateLabel, stageTone } from '../lib/format';
import type { LibraryContent, LibraryItem } from '../types';
import { RichSummaryBlock } from './RichSummaryBlock';

type Props = {
  item: LibraryItem;
  index: number;
  content: LibraryContent | undefined;
  isLoadingContent: boolean;
  isListenUpdating: boolean;
  inChat: boolean;
  chatLimitReached: boolean;
  onToggleChat: () => void;
  onToggleListenStatus: () => void;
};

export function LibraryCard({
  item,
  index,
  content,
  isLoadingContent,
  isListenUpdating,
  inChat,
  chatLimitReached,
  onToggleChat,
  onToggleListenStatus
}: Props): JSX.Element {
  const audioUrl = item.audio_url ? `${API_BASE_URL}${item.audio_url}` : null;

  return (
    <article
      className="animate-[fade-in_320ms_ease-out_both] rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      style={{ animationDelay: `${Math.min(index * 40, 260)}ms` }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          {item.status === 'completed' && (
            <input
              type="checkbox"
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
              className="mt-1 h-4 w-4 cursor-pointer accent-ink-900"
            />
          )}
          <div className="min-w-0">
            <h3 className="line-clamp-2 text-base font-bold text-ink-950">{item.title}</h3>
            <p className="mt-1 text-xs text-slate-500">{formatAuthors(item.authors)}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${stageTone(item.status)}`}>
            {item.status}
          </span>
          <span className="rounded-full bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
            {item.listen_status}
          </span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button className="soft-btn" onClick={onToggleListenStatus} disabled={isListenUpdating}>
          {isListenUpdating
            ? 'Updating...'
            : item.listen_status === 'listened'
            ? 'Mark Unlistened'
            : 'Mark Listened'}
        </button>
        {item.arxiv_url && (
          <a href={item.arxiv_url} target="_blank" rel="noreferrer" className="soft-btn">
            Open on arXiv
          </a>
        )}
      </div>

      <p className="mt-2 text-xs text-slate-500">Last listened: {formatDateLabel(item.last_listened_at)}</p>

      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-2">
        {audioUrl ? (
          <audio controls preload="none" src={audioUrl} className="w-full" />
        ) : (
          <p className="px-1 py-2 text-xs text-slate-500">Audio not yet generated.</p>
        )}
      </div>

      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">
        {isLoadingContent && <p className="text-slate-500">Loading summary...</p>}
        {!isLoadingContent && (
          <RichSummaryBlock summaryText={content?.summary_text || ''} />
        )}
      </div>
    </article>
  );
}
