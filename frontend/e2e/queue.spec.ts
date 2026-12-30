import { expect, test, type Page } from '@playwright/test';
import {
  addToChat,
  arxivLink,
  badge,
  card,
  panel,
  panelTitle,
  playPaper,
  queueMessage,
  queueSelected,
  searchBox,
  searchSubmit,
  selectBox,
  tab,
  text,
  uploadInput,
  uploadTitle
} from './selectors';
import { makePdf, releaseGate, resetBackend, watchPageErrors } from './support';

let pageErrors: () => string[];

test.beforeEach(async ({ page, request }) => {
  await resetBackend(request);
  pageErrors = watchPageErrors(page);
});

test.afterEach(async ({ request }) => {
  await releaseGate(request);
  expect(pageErrors()).toEqual([]);
});

async function searchAndQueue(page: Page, title: string): Promise<void> {
  await searchBox(page).fill('rag');
  await searchSubmit(page).click();
  await selectBox(card(page, title)).check();
  await queueSelected(page).click();
}

test('a failed job is visible and does not block the queue', async ({ page }) => {
  const failing = 'FAIL Scripted Paper Two';
  await page.goto('/');
  await searchAndQueue(page, failing);

  const job = card(page, failing);
  await expect(text(job, 'Processing failed. Check server logs for details.')).toBeVisible({
    timeout: 30_000
  });

  // It is listed in the library as failed, with nothing to play or chat about.
  await tab(page, 'Library').click();
  const item = card(page, failing);
  await expect(badge(item, 'Failed')).toBeVisible();
  await expect(playPaper(item)).toHaveCount(0);
  await expect(addToChat(item)).toHaveCount(0);

  // The next paper still completes.
  await tab(page, 'Search').click();
  await selectBox(card(page, 'Scripted Paper One')).check();
  await queueSelected(page).click();
  await expect(badge(card(page, 'Scripted Paper One'), 'Ready to play')).toBeVisible({
    timeout: 30_000
  });
});

test('queueing a paper that is already active is skipped', async ({ page, request }) => {
  const held = 'HOLD Scripted Paper Three';
  await page.goto('/');
  await searchAndQueue(page, held);
  // The scripted summary waits for the gate, so the job stays active.
  await expect(badge(card(page, held), 'Making this one now')).toBeVisible();

  await tab(page, 'Search').click();
  await selectBox(card(page, held)).check();
  await queueSelected(page).click();
  await tab(page, 'Search').click();
  await expect(queueMessage(page, 'Queued 0, skipped 1 already active/queued.')).toBeVisible();

  // Let the held job finish inside this test, so no worker outlives it.
  await releaseGate(request);
  await tab(page, 'Queue').click();
  await expect(badge(card(page, held), 'Ready to play')).toBeVisible({ timeout: 30_000 });
});

test('uploaded PDFs become podcasts, except a scan without text', async ({ page }) => {
  await page.goto('/');
  await uploadInput(page).setInputFiles([
    { name: 'thesis_final.pdf', mimeType: 'application/pdf', buffer: makePdf('My findings on bridges. '.repeat(30)) },
    { name: 'scan.pdf', mimeType: 'application/pdf', buffer: makePdf('Page 1') }
  ]);
  await uploadTitle(page, 'thesis_final.pdf').fill('My Thesis');
  await queueSelected(page).click();

  await expect(badge(card(page, 'My Thesis'), 'Ready to play')).toBeVisible({ timeout: 30_000 });
  await expect(text(card(page, 'scan'), 'No text could be read from this PDF')).toBeVisible();

  await tab(page, 'Library').click();
  await playPaper(card(page, 'My Thesis')).click();
  await expect(panelTitle(page, 'My Thesis')).toBeVisible();
  await expect(arxivLink(panel(page))).toHaveCount(0);
});
