import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import * as api from './api';
import type { JobsResponse, LibraryItem } from './types';

vi.mock('./api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./api')>();
  return {
    ...actual,
    searchPapers: vi.fn(),
    enqueuePapers: vi.fn(),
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
  vi.mocked(api.fetchJobs).mockReset().mockResolvedValue(emptyJobs);
  vi.mocked(api.fetchLibrary).mockReset().mockResolvedValue([]);
  vi.mocked(api.fetchLibraryContent)
    .mockReset()
    .mockResolvedValue({ arxiv_id: 'x', summary_text: null });
  vi.mocked(api.searchPapers).mockReset().mockResolvedValue([]);
});

describe('App', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // Answers through fetch, because the wake-up handling reads the status code.
  async function openLibraryWithSleepingDatabase(wakesAfterMs: number): Promise<void> {
    const actual = await vi.importActual<typeof api>('./api');
    vi.mocked(api.fetchLibrary).mockImplementation(actual.fetchLibrary);
    const wakesAt = Date.now() + wakesAfterMs;
    vi.stubGlobal('fetch', async () =>
      Date.now() < wakesAt
        ? new Response('{}', { status: 500 })
        : Response.json([libraryItem('2401.00001', 'Alpha Paper')])
    );
    render(<App />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    fireEvent.click(screen.getByRole('button', { name: 'Library' }));
  }

  it('says it is waking up instead of showing an empty library, then loads it', async () => {
    vi.useFakeTimers();
    await openLibraryWithSleepingDatabase(90_000);

    await act(() => vi.advanceTimersByTimeAsync(80_000));
    expect(screen.getByText('Waking up')).toBeInTheDocument();
    expect(screen.queryByText('No library matches')).not.toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(15_000));
    expect(screen.getByText('Alpha Paper')).toBeInTheDocument();
    expect(screen.queryByText('Waking up')).not.toBeInTheDocument();
  });

  it('stops polling a backend that never wakes, so the apps can scale to zero', async () => {
    vi.useFakeTimers();
    await openLibraryWithSleepingDatabase(Infinity);

    await act(() => vi.advanceTimersByTimeAsync(200_000));
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    const calls = vi.mocked(api.fetchLibrary).mock.calls.length;
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(vi.mocked(api.fetchLibrary).mock.calls.length).toBe(calls);
  });

  it('shows the search error message', async () => {
    const user = userEvent.setup();
    vi.mocked(api.searchPapers).mockRejectedValue(new Error('Request failed (500).'));
    render(<App />);

    await user.click(searchSubmitButton());

    expect(await screen.findByText('Request failed (500).')).toBeInTheDocument();
  });

  it('keeps a successful enqueue when the next queue refresh fails', async () => {
    const user = userEvent.setup();
    vi.mocked(api.searchPapers).mockResolvedValue([
      { arxiv_id: '2501.00001', title: 'Alpha', authors: [], abstract: '', published: '2025-01-01' }
    ]);
    vi.mocked(api.enqueuePapers).mockImplementationOnce(async () => {
      vi.mocked(api.fetchJobs).mockRejectedValueOnce(new Error('Offline'));
      return { queued_count: 1, skipped_count: 0 };
    });
    render(<App />);
    await user.click(searchSubmitButton());
    await user.click(await screen.findByRole('checkbox', { name: 'Select Alpha' }));
    await user.click(screen.getByRole('button', { name: 'Queue 1 paper' }));

    expect(await screen.findByRole('heading', { name: 'Queue' })).toBeInTheDocument();
    expect(screen.getByText('Queued 1 paper')).toBeInTheDocument();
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
