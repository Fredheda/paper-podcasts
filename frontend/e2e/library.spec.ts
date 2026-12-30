import { expect, test } from '@playwright/test';
import {
  audio,
  audioError,
  backToLibrary,
  badge,
  boardPart,
  card,
  justListen,
  languageSelect,
  libraryFilter,
  markListened,
  openPaper,
  panel,
  panelTitle,
  pauseButton,
  playerBar,
  playPaper,
  queueSelected,
  readSummary,
  resultsCounter,
  searchBox,
  searchSubmit,
  selectBox,
  summaryHeading,
  summaryScripts,
  tab,
  text,
  voiceSelect,
  whiteboard
} from './selectors';
import { queueByApi, resetBackend, watchPageErrors } from './support';

let pageErrors: () => string[];

test.beforeEach(async ({ page, request }) => {
  await resetBackend(request);
  pageErrors = watchPageErrors(page);
});

test.afterEach(() => {
  expect(pageErrors()).toEqual([]);
});

test('search, queue, process, read and play a paper', async ({ page, request }) => {
  await page.goto('/');

  await searchBox(page).fill('rag');
  await searchSubmit(page).click();
  await expect(resultsCounter(page, 3)).toBeVisible();
  await selectBox(card(page, 'Scripted Paper One')).check();
  await queueSelected(page).click();

  await expect(badge(card(page, 'Scripted Paper One'), 'Ready to play')).toBeVisible({
    timeout: 30_000
  });

  await tab(page, 'Library').click();
  const item = card(page, 'Scripted Paper One');
  await expect(badge(item, 'New')).toBeVisible();
  await openPaper(item, 'Scripted Paper One').click();
  await expect(summaryHeading(panel(page), 'Scripted summary')).toBeVisible();
  await expect(summaryScripts(panel(page))).toHaveCount(0);

  // The player points at the proxied route and the browser can load it.
  await playPaper(item).click();
  await expect(audio(page)).toHaveAttribute('src', '/api/library/2501.00001/audio');
  await expect
    .poll(() => audio(page).evaluate((element: HTMLAudioElement) => element.duration))
    .toBeGreaterThan(0);

  // A Range request through server.js is answered with a partial response.
  const ranged = await request.get('/api/library/2501.00001/audio', {
    headers: { Range: 'bytes=0-99' }
  });
  expect(ranged.status()).toBe(206);
  expect(ranged.headers()['content-range']).toMatch(/^bytes 0-99\//);
});

test('audio keeps playing across tabs', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await queueByApi(request, 'Scripted Paper One');
  await page.goto('/');
  await tab(page, 'Library').click();
  await playPaper(card(page, 'Scripted Paper One')).click({ timeout: 30_000 });

  const position = (): Promise<number> =>
    audio(page).evaluate((element: HTMLAudioElement) => element.currentTime);
  await expect.poll(position).toBeGreaterThan(0.5);
  const beforeSwitch = await position();

  await tab(page, 'Search').click();
  await expect(playerBar(page)).toBeVisible();
  await expect.poll(position).toBeGreaterThan(beforeSwitch + 1);

  await pauseButton(playerBar(page)).click();
  expect(await audio(page).evaluate((element: HTMLAudioElement) => element.paused)).toBe(true);
});

test('the whiteboard is drawn as the audio plays, and is optional', async ({ page, request }) => {
  await queueByApi(request, 'Scripted Paper One');
  await page.goto('/');
  await tab(page, 'Library').click();
  await playPaper(card(page, 'Scripted Paper One')).click({ timeout: 30_000 });

  await expect(text(whiteboard(page), 'Drawn fixture')).toBeVisible();
  await expect(text(whiteboard(page), '2. Points')).toHaveCount(0);
  await boardPart(page, '2. Points').click();
  await expect(text(whiteboard(page), '2. Points')).toBeVisible();
  await expect(text(whiteboard(page), '28.4')).toBeVisible();
  await expect(text(whiteboard(page), 'Best so far')).toBeVisible();

  await justListen(page).click();
  await expect(whiteboard(page)).toHaveCount(0);
  expect(await audio(page).evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
});

test('a paper is written and read in the chosen language and voice', async ({ page }) => {
  await page.goto('/');
  await searchBox(page).fill('rag');
  await searchSubmit(page).click();
  await selectBox(card(page, 'Scripted Paper One')).check();
  await voiceSelect(page).selectOption('Talia, warm and soft');
  await languageSelect(page).selectOption('German');
  await queueSelected(page).click();
  await expect(badge(card(page, 'Scripted Paper One'), 'Ready to play')).toBeVisible({
    timeout: 30_000
  });

  await tab(page, 'Library').click();
  await playPaper(card(page, 'Scripted Paper One')).click();
  await expect(text(panel(page), 'Written in GERMAN.')).toBeVisible();
  await boardPart(page, '2. Points').click();
  await expect(text(panel(page), 'TALIA')).toBeVisible({ timeout: 15_000 });
});

test('audio that failed to load plays on the next try', async ({ page, request }) => {
  await page.route(
    '**/api/library/*/audio',
    (route) => route.fulfill({ contentType: 'audio/mpeg', body: 'not audio' }),
    { times: 1 }
  );
  await queueByApi(request, 'Scripted Paper One');
  await page.goto('/');
  await tab(page, 'Library').click();
  const play = playPaper(card(page, 'Scripted Paper One'));
  await play.click({ timeout: 30_000 });
  await expect(audioError(page)).toBeVisible();

  await play.click();
  await expect
    .poll(() => audio(page).evaluate((element: HTMLAudioElement) => element.currentTime))
    .toBeGreaterThan(0);
});

test('another paper can be shown while the audio keeps playing', async ({ page, request }) => {
  const other = 'FAIL Scripted Paper Two';
  await queueByApi(request, 'Scripted Paper One');
  await queueByApi(request, other);
  await page.goto('/');
  await tab(page, 'Library').click();
  await playPaper(card(page, 'Scripted Paper One')).click({ timeout: 30_000 });
  await expect(panelTitle(page, 'Scripted Paper One')).toBeVisible();

  await openPaper(card(page, other), other).click();
  await expect(panelTitle(page, other)).toBeVisible();
  await expect(audio(page)).toHaveAttribute('src', '/api/library/2501.00001/audio');
  await pauseButton(playerBar(page)).click();
});

test('listen status survives a reload', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await queueByApi(request, 'Scripted Paper One');
  await page.goto('/');
  await tab(page, 'Library').click();
  const item = card(page, 'Scripted Paper One');
  await expect(badge(item, 'New')).toBeVisible({ timeout: 30_000 });

  await openPaper(item, 'Scripted Paper One').click();
  await readSummary(page).click();
  await markListened(page).click();
  await backToLibrary(page).click();
  await expect(badge(item, 'Listened')).toBeVisible();

  await page.reload();
  await tab(page, 'Library').click();
  await expect(badge(card(page, 'Scripted Paper One'), 'Listened')).toBeVisible();

  await libraryFilter(page, 'Heard').click();
  await expect(card(page, 'Scripted Paper One')).toBeVisible();
  await libraryFilter(page, 'To hear').click();
  await expect(card(page, 'Scripted Paper One')).toHaveCount(0);
});
