import { expect, type Page } from '@playwright/test';
import {
  addToChat,
  badge,
  card,
  chatAnswer,
  chatDrawing,
  chatError,
  chatImages,
  chatInput,
  chatNew,
  chatRetry,
  chatSend,
  chatStatus,
  chatSuggestion,
  openChat,
  pageBody,
  processPaper,
  tab,
  whatsNew
} from './selectors';
import { chatRequests, queueByApi, releaseGate, test } from './support';

async function openChatOnProcessedPaper(page: Page): Promise<void> {
  await page.goto('/');
  await tab(page, 'Library').click();
  const item = card(page, 'Scripted Paper One');
  await expect(badge(item, 'New')).toBeVisible({ timeout: 30_000 });
  await addToChat(item).check();
  await openChat(page).click();
}

async function ask(page: Page, question: string): Promise<void> {
  await chatInput(page).fill(question);
  await chatSend(page).click();
}

test('chat streams through the proxy and is grounded in the stored extract', async ({
  page,
  request
}) => {
  await queueByApi(request, 'Scripted Paper One');
  await openChatOnProcessedPaper(page);

  await ask(page, 'slow question');
  // The first chunk is on screen while the stream is still held open.
  await expect(chatAnswer(page, 'First chunk.')).toBeVisible();
  await expect(chatAnswer(page, 'Second chunk.')).toHaveCount(0);
  await expect(chatStatus(page)).toContainText('trying again');

  await releaseGate(request);
  await expect(chatAnswer(page, 'Third chunk.')).toBeVisible();

  const [chat] = await chatRequests(request);
  expect(chat.papers).toEqual([
    {
      arxiv_id: '2501.00001',
      title: 'Scripted Paper One',
      text: expect.stringContaining('Body text of the fixture.')
    }
  ]);
});

test('with no paper selected, the chat finds the papers in the library itself', async ({
  page,
  request
}) => {
  await queueByApi(request, 'Scripted Paper One');
  await page.goto('/');
  await tab(page, 'Library').click();
  await expect(badge(card(page, 'Scripted Paper One'), 'New')).toBeVisible({ timeout: 30_000 });
  await openChat(page).click();

  await ask(page, 'what do my papers say?');
  await expect(chatStatus(page)).toContainText('Scripted Paper One');

  await releaseGate(request);
  await expect(chatAnswer(page, 'Body text of the fixture.')).toBeVisible();
  // An image in an answer could send the conversation to another site.
  await expect(chatImages(page)).toHaveCount(0);
});

test('an answer shows the drawing in it', async ({ page, request }) => {
  await queueByApi(request, 'Scripted Paper One');
  await openChatOnProcessedPaper(page);

  await ask(page, 'draw it');
  await expect(chatDrawing(page, 'Before and after')).toContainText('Best so far');
  await expect(chatAnswer(page, 'First chunk.')).toBeVisible();
  await expect(chatAnswer(page, 'Third chunk.')).toBeVisible();
});

test('a suggested new paper is processed only after a press of its button', async ({
  page,
  request
}) => {
  await queueByApi(request, 'Scripted Paper One');
  await page.goto('/');
  await tab(page, 'Library').click();
  await expect(badge(card(page, 'Scripted Paper One'), 'New')).toBeVisible({ timeout: 30_000 });
  await openChat(page).click();
  await whatsNew(page).click();

  // Processing a finished paper again would cost money again.
  const known = chatSuggestion(page, 'Scripted Paper One');
  await expect(badge(known, 'In your library')).toBeVisible();
  await expect(processPaper(known)).toHaveCount(0);

  const found = chatSuggestion(page, 'HOLD Scripted Paper Three');
  await expect(processPaper(found)).toBeEnabled();
  const { jobs } = await (await request.get('/api/jobs')).json();
  expect(jobs).toHaveLength(1);

  await processPaper(found).click();
  await expect(badge(found, 'In the queue')).toBeVisible();
  await releaseGate(request);
  await expect(badge(found, 'In your library')).toBeVisible({ timeout: 30_000 });
});

test('a follow-up question continues the session, and New starts another', async ({
  page,
  request
}) => {
  await queueByApi(request, 'Scripted Paper One');
  await openChatOnProcessedPaper(page);

  await ask(page, 'first');
  await expect(chatAnswer(page, 'Third chunk.')).toHaveCount(1);
  await ask(page, 'second');
  await expect(chatAnswer(page, 'Third chunk.')).toHaveCount(2);
  await chatNew(page).click();
  await ask(page, 'third');
  await expect(chatAnswer(page, 'Third chunk.')).toHaveCount(1);

  const chats = await chatRequests(request);
  expect(chats.map((entry) => entry.session_id)).toEqual([null, 'sesn_e2e', null]);
});

test('a broken stream shows the fixed error, never the raw one, and Try again asks once more', async ({
  page,
  request
}) => {
  await queueByApi(request, 'Scripted Paper One');
  await openChatOnProcessedPaper(page);

  await ask(page, 'boom');
  await expect(chatError(page, 'The assistant hit an error. Please try again.')).toBeVisible();
  for (const raw of ['PLANTEDKEY', 'planted.invalid', 'scripted stream failure']) {
    await expect(pageBody(page)).not.toContainText(raw);
  }

  await chatRetry(page).click();
  await expect(chatAnswer(page, 'Third chunk.')).toBeVisible();
  await expect(chatError(page, 'The assistant hit an error. Please try again.')).toHaveCount(0);

  const chats = await chatRequests(request);
  expect(chats.map((entry) => entry.session_id)).toEqual([null, null]);
  // The failed question is asked again, not added to the conversation twice.
  expect(chats[1].messages).toEqual([{ role: 'user', content: 'boom' }]);
});
