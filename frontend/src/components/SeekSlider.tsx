import type { RefObject } from 'react';
import type { AudioTime } from '../hooks/useAudioTime';
import { formatClock } from '../lib/format';

type Props = AudioTime & {
  audioRef: RefObject<HTMLAudioElement>;
  color: string;
  track: string;
  className?: string;
};

export function SeekSlider({ audioRef, time, duration, color, track, className = '' }: Props): JSX.Element {
  const percent = duration ? (time / duration) * 100 : 0;

  return (
    <input
      type="range"
      aria-label="Seek"
      aria-valuetext={`${formatClock(time)} of ${formatClock(duration)}`}
      className={`seek min-w-0 flex-1 ${className}`}
      min={0}
      max={duration ?? 1}
      step="any"
      value={time}
      disabled={!duration}
      style={{ color, background: `linear-gradient(to right, ${color} ${percent}%, ${track} ${percent}%)` }}
      onChange={(event) => {
        if (audioRef.current) audioRef.current.currentTime = Number(event.target.value);
      }}
    />
  );
}
