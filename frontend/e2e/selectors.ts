import type { Locator, Page } from '@playwright/test';

// Every locator of the browser suite. Role, label, visible text or an existing
// CSS class; no test ids. Specs import from here and never call .locator().

export type TabName = 'Search' | 'Queue' | 'Library';

export const tab = (page: Page, name: TabName): Locator =>
  page.getByRole('navigation').getByRole('button', { name });

// Search tab
export const searchBox = (page: Page): Locator =>
  page.getByPlaceholder('Try: retrieval augmented generation');
export const searchSubmit = (page: Page): Locator =>
  page.locator('form').getByRole('button', { name: /^Search/ });
export const uploadInput = (page: Page): Locator => page.getByLabel('Upload your own PDFs');
export const uploadTitle = (page: Page, fileName: string): Locator =>
  page.getByLabel(`Title of ${fileName}`);
export const queueSelected = (page: Page): Locator =>
  page.getByRole('button', { name: /^Queue \d+ papers?$/ });
export const voiceSelect = (page: Page): Locator => page.getByLabel('Voice');
export const languageSelect = (page: Page): Locator => page.getByLabel('Language');
export const resultsCounter = (page: Page, count: number): Locator =>
  page.getByText(`${count} papers found`);
export const queueMessage = (page: Page, text: string): Locator => page.getByText(text);
export const selectBox = (card: Locator): Locator => card.getByRole('checkbox', { name: 'Select' });

// Cards: search results, queue jobs and library items are all <article>s with the
// paper title as heading.
export const card = (page: Page, title: string): Locator =>
  page.locator('article').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
export const badge = (within: Locator, text: string): Locator =>
  within.getByText(text, { exact: true });
export const text = (within: Locator, value: string): Locator => within.getByText(value);

// Library tab
export const libraryFilter = (page: Page, name: 'To hear' | 'Heard'): Locator =>
  page.getByRole('group', { name: 'Filter library' }).getByRole('button', { name });
export const openPaper = (item: Locator, title: string): Locator =>
  item.getByRole('button', { name: title, exact: true });
export const playPaper = (item: Locator): Locator => item.getByRole('button', { name: /^Play / });
export const panel = (page: Page): Locator => page.getByRole('region', { name: 'Selected paper' });
export const panelTitle = (page: Page, title: string): Locator =>
  panel(page).getByRole('heading', { name: title, exact: true });
export const readSummary = (page: Page): Locator =>
  panel(page).getByRole('button', { name: 'Read the summary' });
export const reader = (page: Page): Locator =>
  page.getByRole('region', { name: 'Summary', exact: true });
export const arxivLink = (within: Locator): Locator => within.getByRole('link', { name: 'arXiv' });
export const markListened = (page: Page): Locator =>
  reader(page).getByRole('button', { name: 'Mark listened' });
export const backToLibrary = (page: Page): Locator =>
  page.getByRole('button', { name: 'Back to Library' });
export const summaryHeading = (within: Locator, name: string): Locator =>
  within.getByRole('heading', { name });
export const summaryScripts = (within: Locator): Locator => within.locator('script');
export const addToChat = (item: Locator): Locator =>
  item.getByRole('checkbox', { name: 'Add to chat' });

// Map of papers
export const libraryView = (page: Page, name: 'Covers' | 'Map'): Locator =>
  page.getByRole('group', { name: 'View' }).getByRole('button', { name });
export const topic = (page: Page, name: string): Locator => page.getByRole('region', { name });
export const redrawMap = (page: Page): Locator => page.getByRole('button', { name: 'Redraw' });
export const mapPaper = (within: Locator, label: string): Locator =>
  within.getByRole('button', { name: label });

// Player
export const audio = (page: Page): Locator => page.locator('audio');
export const audioError = (page: Page): Locator =>
  page.getByText('This audio could not be played.');
export const playerBar = (page: Page): Locator => page.getByRole('region', { name: 'Player' });
export const pauseButton = (within: Locator): Locator =>
  within.getByRole('button', { name: 'Pause' });

// Whiteboard
export const whiteboard = (page: Page): Locator => page.getByRole('img', { name: /^Whiteboard/ });
export const boardPart = (page: Page, title: string): Locator =>
  page.getByRole('group', { name: 'Parts of the board' }).getByRole('button', { name: title });
export const justListen = (page: Page): Locator => page.getByRole('button', { name: 'Just listen' });

// Chat panel
export const whatsNew = (page: Page): Locator =>
  page.getByRole('button', { name: 'What’s new for me?' });
export const processPaper = (suggestion: Locator): Locator =>
  suggestion.getByRole('button', { name: /^Process / });
export const chatSuggestion = (page: Page, title: string): Locator =>
  page.getByRole('article', { name: `Suggested: ${title}` });
export const openChat = (page: Page): Locator => page.getByRole('button', { name: 'Open chat' });
export const chatInput = (page: Page): Locator => page.getByPlaceholder('Ask a question…');
export const chatNew = (page: Page): Locator => page.getByRole('button', { name: 'New', exact: true });
export const chatSend = (page: Page): Locator => page.getByRole('button', { name: 'Send' });
export const chatAnswer = (page: Page, value: string): Locator =>
  page.locator('.chat-markdown').getByText(value);
export const chatDrawing = (page: Page, title: string): Locator =>
  page.getByRole('img', { name: `Drawing: ${title}` });
export const chatImages = (page: Page): Locator => page.locator('.chat-markdown img');
export const chatStatus = (page: Page): Locator => page.getByRole('status').filter({ hasText: '…' });
export const chatRetry = (page: Page): Locator => page.getByRole('button', { name: 'Try again' });
export const chatError = (page: Page, message: string): Locator => page.getByText(message);
export const pageBody = (page: Page): Locator => page.locator('body');
