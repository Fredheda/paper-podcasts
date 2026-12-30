import { useState } from 'react';
import { isRefused, uploadPdf } from '../api';
import type { Narration } from '../lib/narration';
import type { EnqueueResponse } from '../types';

type Upload = { file: File; title: string };

export type Uploads = {
  files: Upload[];
  uploading: boolean;
  error: string | null;
  add: (files: File[]) => void;
  rename: (file: File, title: string) => void;
  remove: (file: File) => void;
  /** Uploads every file. Those that fail stay in the list. */
  send: (narration: Narration) => Promise<{ result: EnqueueResponse; error: string | null }>;
};

/** The user's own PDFs, from picking them until the server has them. */
export function useUploads(): Uploads {
  const [files, setFiles] = useState<Upload[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function remove(file: File): void {
    setFiles((previous) => previous.filter((upload) => upload.file !== file));
  }

  return {
    files,
    uploading,
    error,
    add: (picked) => {
      const added = picked.map((file) => ({ file, title: file.name.replace(/\.pdf$/i, '') }));
      setFiles((previous) => [...previous, ...added]);
      setError(null);
    },
    rename: (file, title) =>
      setFiles((previous) => previous.map((upload) => (upload.file === file ? { file, title } : upload))),
    remove,
    send: async (narration) => {
      setUploading(true);
      setError(null);
      const result = { queued_count: 0, skipped_count: 0 };
      let failure: string | null = null;
      for (const { file, title } of files) {
        try {
          const answer = await uploadPdf(file, title.trim() || file.name, narration);
          result.queued_count += answer.queued_count;
          result.skipped_count += answer.skipped_count;
          remove(file);
        } catch (cause) {
          failure = isRefused(cause)
            ? `“${file.name}” is not a PDF, or is larger than 30 MB.`
            : `“${file.name}” could not be uploaded. Please try again.`;
        }
      }
      setUploading(false);
      setError(failure);
      return { result, error: failure };
    }
  };
}
