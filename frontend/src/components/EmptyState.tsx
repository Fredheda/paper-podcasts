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
    <div className={`${className} rounded-panel border-2 border-dashed border-line px-6 py-12 text-center`}>
      <h2 className="text-[1.375rem]">{title}</h2>
      <p className="mt-2 text-muted">{description}</p>
    </div>
  );
}
