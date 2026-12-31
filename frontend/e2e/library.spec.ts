import { expect, type APIResponse } from '@playwright/test';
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
  libraryView,
  mapPaper,
  redrawMap,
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
  topic,
  voiceSelect,
  whiteboard
} from './selectors';
import { queueByApi, releaseGate, test } from './support';

test('search, queue, read and play a paper in the chosen language and voice', async ({ page, request }) => {
  await page.goto('/');

  await searchBox(page).fill('rag');
  await searchSubmit(page).click();
  await expect(resultsCounter(page, 3)).toBeVisible();
  await selectBox(card(page, 'Scripted Paper One')).check();
  await voiceSelect(page).selectOption('Talia, warm and soft');
  await languageSelect(page).selectOption('German');
  await queueSelected(page).click();

  await expect(badge(card(page, 'Scripted Paper One'), 'Ready to play')).toBeVisible({
    timeout: 30_000
  });

  await tab(page, 'Library').click();
  const item = card(page, 'Scripted Paper One');
  await expect(badge(item, 'New')).toBeVisible();
  await openPaper(item, 'Scripted Paper One').click();
  await expect(summaryHeading(panel(page), 'Scripted summary')).toBeVisible();
  await expect(text(panel(page), 'Written in GERMAN.')).toBeVisible();
  await expect(summaryScripts(panel(page))).toHaveCount(0);

  // The player points at the proxied route and the browser can load it.
  await playPaper(item).click();
  await expect(audio(page)).toHaveAttribute('src', '/api/library/2501.00001/audio');
  await expect
    .poll(() => audio(page).evaluate((element: HTMLAudioElement) => element.duration))
    .toBeGreaterThan(0);

  await boardPart(page, '2. Points').click();
  await expect(text(panel(page), 'TALIA')).toBeVisible();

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
  const summaries: string[] = [];
  page.on('request', (req) => {
    if (req.url().endsWith('/content')) summaries.push(new URL(req.url()).pathname);
  });
  await queueByApi(request, 'Scripted Paper One');
  await queueByApi(request, other);
  await page.goto('/');
  await tab(page, 'Library').click();
  await playPaper(card(page, 'Scripted Paper One')).click({ timeout: 30_000 });
  await expect(panelTitle(page, 'Scripted Paper One')).toBeVisible();

  await expect(summaryHeading(panel(page), 'Scripted summary')).toBeVisible();
  expect(summaries).toEqual(['/api/library/2501.00001/content']);
  await openPaper(card(page, other), other).click();
  await expect(panelTitle(page, other)).toBeVisible();
  await expect(text(panel(page), 'No summary available.')).toBeVisible();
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

test('the map shows how papers relate and leads from one to the next', async ({ page, request }) => {
  await queueByApi(request, 'Scripted Paper One');
  await queueByApi(request, 'HOLD Scripted Paper Three');
  await releaseGate(request);
  await page.goto('/');
  await tab(page, 'Library').click();
  await expect(badge(card(page, 'Scripted Paper One'), 'New')).toBeVisible({ timeout: 30_000 });
  await expect(badge(card(page, 'HOLD Scripted Paper Three'), 'New')).toBeVisible({ timeout: 30_000 });

  await libraryView(page, 'Map').click();
  await mapPaper(topic(page, 'Fixtures'), 'No. 2501.00001').click();
  await expect(panelTitle(page, 'Scripted Paper One')).toBeVisible();
  await expect(text(panel(page), 'Built on by')).toBeVisible();
  await mapPaper(panel(page), 'The later fixture extends the earlier one.').click();
  await expect(panelTitle(page, 'HOLD Scripted Paper Three')).toBeVisible();
  await expect(text(panel(page), 'Builds on')).toBeVisible();

  const redrawn = page.waitForResponse((response) => response.request().method() === 'POST' && response.ok());
  await redrawMap(page).click();
  await redrawn;
  await expect(topic(page, 'Fixtures')).toBeVisible();
});

test('each person has their own library', async ({ page, browser, request }) => {
  await queueByApi(request, 'Scripted Paper One');
  await page.goto('/');
  await tab(page, 'Library').click();
  await expect(badge(card(page, 'Scripted Paper One'), 'New')).toBeVisible({ timeout: 30_000 });

  // The sign-in in front of the site sets this header.
  const friend = await browser.newContext({
    extraHTTPHeaders: { 'X-MS-CLIENT-PRINCIPAL-ID': 'a-friend' }
  });
  try {
    for (const path of ['/api/library', '/api/jobs']) {
      expect(await (await friend.request.get(path)).text()).not.toContain('Scripted Paper One');
    }
    for (const part of ['content', 'board', 'audio']) {
      const response = await friend.request.get(`/api/library/2501.00001/${part}`);
      expect(response.status(), part).toBe(404);
    }
    const chat = (arxivIds: string[]): Promise<APIResponse> =>
      friend.request.post('/api/chat/stream', {
        data: { arxiv_ids: arxivIds, messages: [{ role: 'user', content: 'What is in it?' }] }
      });
    expect((await chat(['2501.00001'])).status()).toBe(404);
    expect(await (await chat([])).text()).not.toContain('Body text of the fixture.');

    // The same paper again, for the friend: neither changes the other's.
    await queueByApi(friend.request, 'Scripted Paper One');
    await expect
      .poll(async () => {
        const listened = await friend.request.post('/api/library/2501.00001/listen', {
          data: { listen_status: 'listened' }
        });
        return listened.status();
      })
      .toBe(200);
  } finally {
    await friend.close();
  }

  await page.reload();
  await tab(page, 'Library').click();
  await expect(badge(card(page, 'Scripted Paper One'), 'New')).toBeVisible();
});
