import type { BoardStep, ChatDrawing, ChatEntry, ChatMessage } from '../types';

/** Adds to the answer that is being written, which is the last entry. */
export function addPart(entries: ChatEntry[], part: string | ChatDrawing): ChatEntry[] {
  const { role, parts } = entries[entries.length - 1];
  const last = parts.at(-1);
  if (typeof part === 'string' && typeof last === 'string') {
    return [...entries.slice(0, -1), { role, parts: [...parts.slice(0, -1), last + part] }];
  }
  // Only line breaks stand between two drawings.
  if (typeof part === 'string' && !part.trim()) return entries;
  return [...entries.slice(0, -1), { role, parts: [...parts, part] }];
}

export function addStep(entries: ChatEntry[], step: BoardStep): ChatEntry[] {
  const { role, parts } = entries[entries.length - 1];
  const drawing = parts.at(-1);
  if (typeof drawing !== 'object') return entries;
  return [
    ...entries.slice(0, -1),
    { role, parts: [...parts.slice(0, -1), { ...drawing, steps: [...drawing.steps, step] }] }
  ];
}

/** What Claude is told about an entry when the conversation goes on in a new session. */
export function toMessage({ role, parts }: ChatEntry): ChatMessage {
  const texts = parts.map((part) => (typeof part === 'string' ? part : `[Drawing: ${part.title}]`));
  return { role, content: texts.join('\n\n') };
}

/** Whether nothing of it is on the page yet. */
export function isEmpty({ parts }: ChatEntry): boolean {
  return parts.every((part) => typeof part !== 'string' && part.steps.length === 0);
}
