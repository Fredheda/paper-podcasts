type Props<Value extends string> = {
  label: string;
  options: Record<Value, string>;
  value: Value;
  onChange: (value: Value) => void;
};

export function Switch<Value extends string>({ label, options, value, onChange }: Props<Value>): JSX.Element {
  return (
    <div role="group" aria-label={label} className="flex w-fit rounded-full bg-surface p-1">
      {(Object.keys(options) as Value[]).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className="min-h-11 rounded-full px-5 text-sm font-semibold aria-pressed:bg-ink aria-pressed:text-on-ink"
        >
          {options[option]}
        </button>
      ))}
    </div>
  );
}
