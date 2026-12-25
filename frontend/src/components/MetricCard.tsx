export function MetricCard({
  label,
  value,
  accent
}: {
  label: string;
  value: number;
  accent: 'mint' | 'slate' | 'emerald' | 'rose';
}): JSX.Element {
  const tone: Record<'mint' | 'slate' | 'emerald' | 'rose', string> = {
    mint: 'from-mint-500/20 to-cyan-500/10 text-ink-950',
    slate: 'from-slate-300/35 to-slate-100/60 text-ink-900',
    emerald: 'from-emerald-300/30 to-emerald-100/60 text-emerald-800',
    rose: 'from-rose-300/30 to-rose-100/60 text-rose-800'
  };

  return (
    <div className={`rounded-2xl border border-slate-200 bg-gradient-to-br p-4 shadow-sm ${tone[accent]}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-black">{value}</p>
    </div>
  );
}
