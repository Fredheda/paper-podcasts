export function EmptyState({
  title,
  description,
  className = ''
}: {
  title: string;
  description: string;
  className?: string;
}): JSX.Element {
  return (
    <div className={`${className} rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center`}>
      <h3 className="text-base font-bold text-ink-950">{title}</h3>
      <p className="mt-1 text-sm text-slate-600">{description}</p>
    </div>
  );
}
