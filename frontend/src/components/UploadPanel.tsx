import type { Uploads } from '../hooks/useUploads';
import type { Narration } from '../lib/narration';
import { Alert } from './Alert';
import { QueueBar } from './QueueBar';

type Props = {
  uploads: Uploads;
  disabled: boolean;
  narration: Narration;
  onNarrationChange: (narration: Narration) => void;
  onQueue: () => void;
};

/** Queues the user's own PDFs, each under a title they can change. */
export function UploadPanel({ uploads, disabled, narration, onNarrationChange, onQueue }: Props): JSX.Element {
  const { files, uploading, error, rename, remove } = uploads;

  return (
    <section aria-label="Your own PDFs">
      {files.length > 0 && (
        <>
          <QueueBar
            message={uploading ? 'Uploading...' : 'Check the titles'}
            count={files.length}
            disabled={disabled || uploading}
            narration={narration}
            onNarrationChange={onNarrationChange}
            onQueue={onQueue}
          />
          <ul className="grid grid-cols-1 gap-2.5">
            {files.map(({ file, title }, index) => (
              <li key={index} className="flex items-center gap-2.5 rounded-card bg-surface p-2.5 pl-5">
                <input
                  className="h-11 min-w-0 flex-1 bg-transparent text-[1.0625rem] font-medium"
                  aria-label={`Title of ${file.name}`}
                  maxLength={500}
                  value={title}
                  disabled={uploading}
                  onChange={(event) => rename(file, event.target.value)}
                />
                <button
                  type="button"
                  className="soft-btn"
                  aria-label={`Remove ${file.name}`}
                  disabled={uploading}
                  onClick={() => remove(file)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <Alert tone="error" message={error} className="mt-3.5" />}
    </section>
  );
}
