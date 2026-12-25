export type ToastTone = 'success' | 'info' | 'error';

export function Toast({ tone, message }: { tone: ToastTone; message: string }): JSX.Element {
  const toneClasses =
    tone === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : tone === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : 'border-sky-200 bg-sky-50 text-sky-700';

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-50 animate-[slide-up_220ms_ease-out]">
      <div className={`rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg ${toneClasses}`}>{message}</div>
    </div>
  );
}
