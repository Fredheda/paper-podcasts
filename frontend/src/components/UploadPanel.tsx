import { useState, type ChangeEvent } from 'react';
import { isRefused, uploadPdf } from '../api';
import type { Narration } from '../lib/narration';
import { Alert } from './Alert';
import { QueueBar } from './QueueBar';

type Upload = { file: File; title: string };

type Props = {
  disabled: boolean;
  narration: Narration;
  onNarrationChange: (narration: Narration) => void;
  onUploaded: (queuedCount: number, allUploaded: boolean) => Promise<void>;
};

/** Queues the user's own PDFs, each under a title they can change. */
export function UploadPanel({ disabled, narration, onNarrationChange, onUploaded }: Props): JSX.Element {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function onPick(event: ChangeEvent<HTMLInputElement>): void {
    const picked = Array.from(event.target.files ?? [], (file) => ({
      file,
      title: file.name.replace(/\.pdf$/i, '').replace(/_+/g, ' ')
    }));
    setUploads((previous) => [...previous, ...picked]);
    setError(null);
    event.target.value = ''; // Or the same file could not be picked again
  }

  function rename(file: File, title: string): void {
    setUploads((previous) => previous.map((upload) => (upload.file === file ? { file, title } : upload)));
  }

  function remove(file: File): void {
    setUploads((previous) => previous.filter((upload) => upload.file !== file));
  }

  async function onQueue(): Promise<void> {
    setUploading(true);
    setError(null);
    let queued = 0;
    let failed: string | null = null;
    for (const { file, title } of uploads) {
      try {
        queued += (await uploadPdf(file, title.trim() || file.name, narration)).queued_count;
        remove(file);
      } catch (cause) {
        failed = isRefused(cause)
          ? `“${file.name}” is not a PDF, or is larger than 30 MB.`
          : `“${file.name}” could not be uploaded. Please try again.`;
      }
    }
    setUploading(false);
    setError(failed);
    await onUploaded(queued, !failed);
  }

  return (
    <section aria-label="Your own PDFs" className="mt-2.5">
      <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-surface px-5 text-[0.9375rem] font-semibold outline-offset-2 outline-ink has-disabled:cursor-not-allowed has-disabled:opacity-60 has-[:focus-visible]:outline-2">
        <input
          type="file"
          accept="application/pdf"
          multiple
          className="sr-only"
          disabled={uploading}
          onChange={onPick}
        />
        Upload your own PDFs
      </label>

      {uploads.length > 0 && (
        <>
          <QueueBar
            message={uploading ? 'Uploading...' : 'Check the titles'}
            count={uploads.length}
            disabled={disabled || uploading}
            narration={narration}
            onNarrationChange={onNarrationChange}
            onQueue={onQueue}
          />
          <ul className="grid grid-cols-1 gap-2.5">
            {uploads.map(({ file, title }, index) => (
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
