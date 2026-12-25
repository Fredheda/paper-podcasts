export function formatAuthors(authors: { name?: string }[], max = 3): string {
  if (!authors.length) return 'Unknown authors';
  const names = authors.slice(0, max).map((author) => author.name || 'Unknown');
  return authors.length > max
    ? `${names.join(', ')} + ${authors.length - max} more`
    : names.join(', ');
}

export function formatDateLabel(isoDate: string | null): string {
  if (!isoDate) return 'N/A';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return 'N/A';
  return parsed.toLocaleString();
}

export function formatPaperCount(count: number): string {
  return `${count} ${count === 1 ? 'paper' : 'papers'}`;
}

export function formatDay(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return 'N/A';
  return parsed.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function stageTone(stage: string): string {
  if (stage === 'completed') return 'text-good';
  if (stage === 'failed') return 'text-bad';
  return 'text-muted';
}
