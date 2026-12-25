export function formatAuthors(authors: { name?: string }[], max = 3): string {
  if (!authors.length) return 'Unknown authors';
  const names = authors.slice(0, max).map((author) => author.name || 'Unknown');
  return authors.length > max
    ? `${names.join(', ')} + ${authors.length - max} more`
    : names.join(', ');
}

export function formatStage(stage: string): string {
  return stage.replace(/_/g, ' ').replace(/\b\w/g, (letter: string) => letter.toUpperCase());
}

export function formatDateLabel(isoDate: string | null): string {
  if (!isoDate) return 'N/A';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return 'N/A';
  return parsed.toLocaleString();
}

export function stageTone(stage: string): string {
  if (stage === 'completed') return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
  if (stage === 'failed') return 'bg-rose-50 text-rose-700 ring-rose-200';
  if (stage === 'queued') return 'bg-amber-50 text-amber-700 ring-amber-200';
  return 'bg-sky-50 text-sky-700 ring-sky-200';
}

export function formatClock(seconds: number | null): string {
  if (seconds === null) return '-:--';
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
