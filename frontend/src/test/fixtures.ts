import type { JobsResponse, LibraryItem } from '../types';

export const libraryItem = (overrides: Partial<LibraryItem> = {}): LibraryItem => ({
  title: 'Alpha Paper',
  arxiv_id: '2301.00001',
  authors: [{ name: 'Ada Lovelace' }],
  status: 'completed',
  listen_status: 'unlistened',
  last_listened_at: null,
  arxiv_url: 'https://arxiv.org/abs/2301.00001',
  audio_url: null,
  ...overrides
});

export const emptyJobs: JobsResponse = {
  counts: { queued: 0, active: 0, completed: 0, failed: 0 },
  jobs: []
};
