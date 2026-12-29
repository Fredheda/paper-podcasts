import type { Connection } from '../hooks/useBackendData';

/** Shown only while the backend is waking up or can't be reached. */
export function ConnectionNotice({
  connection,
  wakingMessage,
  className = ''
}: {
  connection: Connection;
  wakingMessage: string;
  className?: string;
}): JSX.Element | null {
  if (connection !== 'waking' && connection !== 'unreachable') return null;
  const waking = connection === 'waking';

  return (
    <div role="status" className={`${className} flex animate-fade-in items-center gap-4 rounded-row bg-surface px-5 py-4`}>
      {waking && (
        <span aria-hidden="true" className="size-3 flex-none animate-pulse rounded-full bg-marigold" />
      )}
      <div className="flex-1 text-[0.9375rem]">
        <p className="font-semibold">{waking ? 'Waking up' : 'Paper Podcasts is not answering'}</p>
        <p className="text-muted">{waking ? wakingMessage : 'Reload the page to try again.'}</p>
      </div>
      {!waking && (
        <button type="button" className="soft-btn" onClick={() => window.location.reload()}>
          Reload
        </button>
      )}
    </div>
  );
}
