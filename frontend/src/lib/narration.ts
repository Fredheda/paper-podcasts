type Option = { value: string; label: string };

/** Voices and languages must be in `src/models/narration.py` too. */
export const VOICES: Option[] = [
  { value: 'WQP7cQUF5aAS6Axh5yaa', label: 'Elara, crisp narrator' },
  { value: 'OZ0L6eISlOejga3XjDFt', label: 'Talia, warm and soft' },
  { value: '22N9cF8z0o7y23njdyaY', label: 'Florence, atmospheric' },
  { value: '6WwXjDDEMyNmFG95zycZ', label: 'Eldrin, British baritone' },
  { value: 'ktkP7Nsj67dw2zcplQYt', label: 'Lawrence, bright and clear' },
  { value: '8dEUmyPMdDdK91vboYih', label: 'Sawyer, late-night storyteller' }
];

export const LANGUAGES: Option[] = [
  { value: 'en', label: 'English' },
  { value: 'de', label: 'German' },
  { value: 'fr', label: 'French' },
  { value: 'es', label: 'Spanish' },
  { value: 'it', label: 'Italian' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'nl', label: 'Dutch' },
  { value: 'pl', label: 'Polish' }
];

export type Narration = { voice: string; language: string };

export function describeNarration({ voice, language }: Narration): string {
  const label = (options: Option[], value: string): string | undefined =>
    options.find((option) => option.value === value)?.label;
  return `${label(VOICES, voice)}, in ${label(LANGUAGES, language)}`;
}

export const DEFAULT_NARRATION: Narration = { voice: VOICES[0].value, language: LANGUAGES[0].value };
