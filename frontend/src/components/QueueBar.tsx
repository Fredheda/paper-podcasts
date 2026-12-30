import { formatPaperCount } from '../lib/format';
import { LANGUAGES, VOICES, type Narration } from '../lib/narration';
import { SelectField } from './SelectField';

type Props = {
  message: string;
  /** How many papers the button queues. */
  count: number;
  disabled: boolean;
  narration: Narration;
  onNarrationChange: (narration: Narration) => void;
  onQueue: () => void;
};

export function QueueBar({ message, count, disabled, narration, onNarrationChange, onQueue }: Props): JSX.Element {
  return (
    <div className="my-3.5 flex flex-wrap items-center gap-x-5 gap-y-2.5 rounded-card bg-bar p-2.5 pl-5 text-on-bar">
      <p className="flex-1 text-[0.9375rem] font-semibold">{message}</p>
      <div className="flex gap-3 text-[0.9375rem] font-medium max-lg:order-last max-lg:w-full max-md:flex-col max-md:pr-2.5">
        <SelectField
          label="Voice"
          options={VOICES}
          value={narration.voice}
          onChange={(voice) => onNarrationChange({ ...narration, voice })}
        />
        <SelectField
          label="Language"
          options={LANGUAGES}
          value={narration.language}
          onChange={(language) => onNarrationChange({ ...narration, language })}
        />
      </div>
      <button
        type="button"
        className="highlight-btn focus-visible:outline-on-bar max-md:px-4"
        onClick={onQueue}
        disabled={disabled || !count}
      >
        {count ? `Queue ${formatPaperCount(count)}` : 'Queue papers'}
      </button>
    </div>
  );
}
