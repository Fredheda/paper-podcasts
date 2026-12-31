import type { ChangeEvent } from 'react';
import type { Uploads } from '../hooks/useUploads';

/** Picks the user's own PDFs. Sits in the search box; phones show only its icon. */
export function UploadButton({ uploads }: { uploads: Uploads }): JSX.Element {
  function onPick(event: ChangeEvent<HTMLInputElement>): void {
    uploads.add(Array.from(event.target.files ?? []));
    event.target.value = ''; // Or the same file could not be picked again
  }

  return (
    <label
      title="Upload your own PDFs"
      className="relative soft-btn flex-none cursor-pointer gap-2 outline-offset-2 outline-ink has-disabled:cursor-not-allowed has-disabled:opacity-60 has-focus-visible:outline-2 max-md:size-11 max-md:px-0 md:h-13.5 md:px-5 md:text-[0.9375rem]"
    >
      <input
        type="file"
        accept="application/pdf"
        multiple
        aria-label="Upload your own PDFs"
        className="sr-only"
        disabled={uploads.uploading}
        onChange={onPick}
      />
      <svg
        aria-hidden="true"
        className="size-5 flex-none"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 15.5V4M7 9l5-5 5 5M4 15.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2.5" />
      </svg>
      <span className="max-md:hidden">Upload PDFs</span>
    </label>
  );
}
