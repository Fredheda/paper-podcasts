export function Alert({
  tone,
  message,
  className = ''
}: {
  tone: 'error' | 'success';
  message: string;
  className?: string;
}): JSX.Element {
  const toneClass =
    tone === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : 'border-emerald-200 bg-emerald-50 text-emerald-700';

  return <p className={`${className} rounded-xl border px-3 py-2 text-sm font-medium ${toneClass}`}>{message}</p>;
}
