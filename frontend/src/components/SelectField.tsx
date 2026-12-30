type Props = {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
};

/** A labelled choice on the dark bar. */
export function SelectField({ label, options, value, onChange }: Props): JSX.Element {
  return (
    <label className="flex items-center gap-2">
      <span className="flex-none max-md:w-20">{label}</span>
      <select
        className="h-11 min-w-0 rounded-full border-r-12 border-transparent bg-surface pl-3.5 text-ink focus-visible:outline-on-bar max-md:flex-1"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
