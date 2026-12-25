export function Alert({
  tone,
  message,
  className = ''
}: {
  tone: 'error' | 'success';
  message: string;
  className?: string;
}): JSX.Element {
  return (
    <p
      className={`${className} rounded-row bg-surface px-5 py-3 text-[0.9375rem] font-medium ${
        tone === 'error' ? 'text-bad' : 'text-good'
      }`}
    >
      {message}
    </p>
  );
}
