export function StatCard({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="rounded-xl border border-white/70 bg-white/85 px-3 py-2 text-center shadow-sm">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="text-xl font-black text-ink-950">{value}</p>
    </div>
  );
}
