import { expect, test } from '@playwright/test';
import {
  audio,
  backendOnline,
  backToLibrary,
  badge,
  card,
  libraryFilter,
  markListened,
  openPaper,
  pauseButton,
  playerBar,
  playPaper,
  queueSelected,
  reader,
  resultsCounter,
  searchBox,
  searchSubmit,
  selectBox,
  summaryHeading,
  summaryScripts,
  tab
} from './selectors';
import { queueByApi, resetBackend, silentMp3, watchPageErrors } from './support';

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
  await expect(backendOnline(page)).toBeVisible();

  await searchBox(page).fill('rag');
  await searchSubmit(page).click();
  await expect(resultsCounter(page, 4)).toBeVisible();
  await selectBox(card(page, 'Scripted Paper One')).check();
  await queueSelected(page).click();

  await expect(badge(card(page, 'Scripted Paper One'), 'Ready to play')).toBeVisible({
    timeout: 30_000
  });

  await tab(page, 'Library').click();
  const item = card(page, 'Scripted Paper One');
  await expect(badge(item, 'New')).toBeVisible();
  await openPaper(item, 'Scripted Paper One').click();
  await expect(summaryHeading(reader(page), 'Scripted summary')).toBeVisible();
  await expect(summaryScripts(reader(page))).toHaveCount(0);

  // The player points at the proxied route and the browser can load it.
  await backToLibrary(page).click();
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

for (const [device, viewport] of [
  ['desktop', { width: 1280, height: 800 }],
  ['phone', { width: 390, height: 844 }]
] as const) {
  test(`audio keeps playing across tabs on ${device}`, async ({ page, request }) => {
    await page.setViewportSize(viewport);
    await page.route('**/api/library/*/audio', (route) =>
      route.fulfill({ contentType: 'audio/mpeg', body: silentMp3(60) })
    );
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
}

test('listen status survives a reload', async ({ page, request }) => {
  await queueByApi(request, 'Scripted Paper One');
  await page.goto('/');
  await tab(page, 'Library').click();
  const item = card(page, 'Scripted Paper One');
  await expect(badge(item, 'New')).toBeVisible({ timeout: 30_000 });

  await openPaper(item, 'Scripted Paper One').click();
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
