import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import * as api from './api';
import type { JobsResponse, LibraryItem } from './types';

vi.mock('./api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./api')>();
  return {
    ...actual,
    checkHealth: vi.fn(),
    searchPapers: vi.fn(),
    fetchJobs: vi.fn(),
    fetchLibrary: vi.fn(),
    fetchLibraryContent: vi.fn(),
    streamChat: vi.fn()
  };
});

const emptyJobs: JobsResponse = {
  counts: { queued: 0, active: 0, completed: 0, failed: 0 },
  jobs: []
};

const libraryItem = (arxiv_id: string, title: string): LibraryItem => ({
  title,
  arxiv_id,
  authors: [{ name: 'Ada Lovelace' }],
  status: 'completed',
  listen_status: 'unlistened',
  last_listened_at: null,
  arxiv_url: `https://arxiv.org/abs/${arxiv_id}`,
  audio_url: null
});

// "Search" is both the nav tab and the form's submit button; pick the submit.
function searchSubmitButton(): HTMLElement {
  const button = screen
    .getAllByRole('button', { name: 'Search' })
    .find((candidate) => candidate.getAttribute('type') === 'submit');
  if (!button) throw new Error('Search submit button not found');
  return button;
}

beforeEach(() => {
  vi.mocked(api.checkHealth).mockReset().mockResolvedValue(undefined);
  vi.mocked(api.fetchJobs).mockReset().mockResolvedValue(emptyJobs);
  vi.mocked(api.fetchLibrary).mockReset().mockResolvedValue([]);
  vi.mocked(api.fetchLibraryContent)
    .mockReset()
    .mockResolvedValue({ arxiv_id: 'x', summary_text: null });
  vi.mocked(api.searchPapers).mockReset().mockResolvedValue([]);
});

describe('App', () => {
  it('shows the search error message', async () => {
    const user = userEvent.setup();
    vi.mocked(api.searchPapers).mockRejectedValue(new Error('Request failed (500).'));
    render(<App />);

    await user.click(searchSubmitButton());

    expect(await screen.findByText('Request failed (500).')).toBeInTheDocument();
  });

  it('filters the library by text', async () => {
    const user = userEvent.setup();
    vi.mocked(api.fetchLibrary).mockResolvedValue([
      libraryItem('2301.00001', 'Alpha Paper'),
      libraryItem('2301.00002', 'Beta Paper')
    ]);
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Library' }));
    expect(await screen.findByText('Alpha Paper')).toBeInTheDocument();
    expect(screen.getByText('Beta Paper')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Filter by title, author or arXiv ID' }), 'alpha');

    expect(screen.getByText('Alpha Paper')).toBeInTheDocument();
    expect(screen.queryByText('Beta Paper')).not.toBeInTheDocument();
  });
});
