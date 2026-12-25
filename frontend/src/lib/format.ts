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

export function formatLeadAuthor(authors: { name?: string }[]): string {
  const lead = authors[0]?.name;
  if (!lead) return 'Unknown authors';
  return authors.length > 1 ? `${lead} et al.` : lead;
}

/** `generating_audio` as "Generating audio". */
export function formatStage(stage: string): string {
  const words = stage.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatClock(seconds: number | null): string {
  if (seconds === null) return '-:--';
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
