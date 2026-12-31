import type { BoardStep, ChatEntry, ChatMessage } from '../types';

/** Adds to the answer that is being written, which is the last entry. */
export function addPart(entries: ChatEntry[], part: ChatEntry['parts'][number]): ChatEntry[] {
  const { role, parts } = entries[entries.length - 1];
  const last = parts.at(-1);
  if (typeof part === 'string' && typeof last === 'string') {
    return [...entries.slice(0, -1), { role, parts: [...parts.slice(0, -1), last + part] }];
  }
  // Only line breaks stand between two drawings, or before suggested papers.
  if (typeof part === 'string' && !part.trim()) return entries;
  return [...entries.slice(0, -1), { role, parts: [...parts, part] }];
}

export function addStep(entries: ChatEntry[], step: BoardStep): ChatEntry[] {
  const { role, parts } = entries[entries.length - 1];
  const drawing = parts.at(-1);
  if (typeof drawing !== 'object' || Array.isArray(drawing)) return entries;
  return [
    ...entries.slice(0, -1),
    { role, parts: [...parts.slice(0, -1), { ...drawing, steps: [...drawing.steps, step] }] }
  ];
}

/** What Claude is told about an entry when the conversation goes on in a new session. */
export function toMessage({ role, parts }: ChatEntry): ChatMessage {
  const texts = parts.map((part) => {
    if (typeof part === 'string') return part;
    if (!Array.isArray(part)) {
      // As Claude wrote it, so that it still knows what the user sees.
      return [`<board>${part.title}`, ...part.steps.map((step) => JSON.stringify(step)), '</board>'].join('\n');
    }
    return part.map((paper) => `Suggested paper: ${paper.title} (${paper.arxiv_id})`).join('\n');
  });
  return { role, content: texts.join('\n\n') };
}

/** Whether nothing of it is on the page yet. */
export function isEmpty({ parts }: ChatEntry): boolean {
  return parts.every((part) => typeof part === 'object' && !Array.isArray(part) && part.steps.length === 0);
}
