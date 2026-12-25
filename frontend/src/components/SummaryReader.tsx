import { useEffect, useRef } from 'react';
import { formatAuthors, formatDateLabel } from '../lib/format';
import type { LibraryContent, LibraryItem } from '../types';
import { Icon } from './Icon';
import { PaperCover } from './PaperCover';
import { RichSummaryBlock } from './RichSummaryBlock';

type Props = {
  item: LibraryItem;
  content: LibraryContent | undefined;
  isLoadingContent: boolean;
  isListenUpdating: boolean;
  playing: boolean;
  onBack: () => void;
  onTogglePlay: () => void;
  onToggleListenStatus: () => void;
  canAsk: boolean;
  onAsk: () => void;
};

export function SummaryReader({
  item,
  content,
  isLoadingContent,
  isListenUpdating,
  playing,
  onBack,
  onTogglePlay,
  onToggleListenStatus,
  canAsk,
  onAsk
}: Props): JSX.Element {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    titleRef.current?.focus({ preventScroll: true });
  }, [item.arxiv_id]);

  return (
    <section aria-label="Summary" className="mx-auto w-full max-w-[760px]">
      <button type="button" onClick={onBack} className="flex min-h-11 items-center gap-2 text-[15px] font-semibold">
        <Icon name="chevronLeft" className="size-[1.0625rem]" />
        Back to Library
      </button>
      <div className="mt-1 rounded-[28px] bg-surface px-5 pb-7 pt-5 md:rounded-panel md:px-10 md:pb-10 md:pt-8">
        <div className="flex items-center gap-4 md:gap-6">
          <PaperCover arxivId={item.arxiv_id} className="w-[84px] rounded-2xl md:w-[120px]" />
          <h1
            ref={titleRef}
            tabIndex={-1}
            className="min-w-0 text-[26px] leading-[1.05] outline-none [overflow-wrap:anywhere] md:text-[38px]"
          >
            {item.title}
          </h1>
        </div>
        <p className="mt-3.5 text-[13px] text-muted">{formatAuthors(item.authors)}</p>
        {item.last_listened_at && (
          <p className="mt-1 text-[13px] text-muted">Last listened: {formatDateLabel(item.last_listened_at)}</p>
        )}
        <div className="mb-6 mt-4 flex flex-wrap items-center gap-1.5 md:gap-2">
          {item.audio_url ? (
            <button type="button" onClick={onTogglePlay} className="soft-btn max-md:px-3 bg-ink text-on-ink">
              <Icon name={playing ? 'pause' : 'play'} className="size-[1.0625rem]" />
              {playing ? 'Pause' : 'Play'}
            </button>
          ) : (
            <p className="text-sm text-muted">Audio not yet generated.</p>
          )}
          <button type="button" onClick={onToggleListenStatus} disabled={isListenUpdating} className="soft-btn max-md:px-3">
            <Icon name="check" className="size-[1.0625rem]" />
            {item.listen_status === 'listened' ? 'Mark unlistened' : 'Mark listened'}
          </button>
          {item.arxiv_url && (
            <a href={item.arxiv_url} target="_blank" rel="noreferrer" className="soft-btn max-md:px-3">
              <Icon name="external" className="size-[1.0625rem]" />
              arXiv
            </a>
          )}
          {canAsk && (
            <button type="button" onClick={onAsk} className="soft-btn max-md:px-3">
              <Icon name="chat" className="size-[1.0625rem]" />
              Ask
            </button>
          )}
        </div>
        <RichSummaryBlock summaryText={content?.summary_text ?? ''} isLoading={isLoadingContent} />
      </div>
    </section>
  );
}
