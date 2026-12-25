import type { RefObject } from 'react';
import { formatClock } from '../lib/format';
import { useAudioTime } from '../hooks/useAudioTime';

type Props = {
  audioRef: RefObject<HTMLAudioElement>;
  /** False while the panel offers a paper that is not in the player yet. */
  loaded: boolean;
  color: string;
  track: string;
};

export function SeekBar({ audioRef, loaded, color, track }: Props): JSX.Element {
  const audioTime = useAudioTime(audioRef);
  const { time, duration } = loaded ? audioTime : { time: 0, duration: null };
  const percent = duration ? (time / duration) * 100 : 0;

  return (
    <div className="flex items-center gap-3.5 text-sm font-semibold tabular-nums">
      <span>{formatClock(time)}</span>
      <input
        type="range"
        aria-label="Seek"
        aria-valuetext={`${formatClock(time)} of ${formatClock(duration)}`}
        className="seek min-w-0 flex-1"
        min={0}
        max={duration ?? 0}
        step="any"
        value={time}
        disabled={!duration}
        style={{ color, background: `linear-gradient(to right, ${color} ${percent}%, ${track} ${percent}%)` }}
        onChange={(event) => {
          if (audioRef.current) audioRef.current.currentTime = Number(event.target.value);
        }}
      />
      <span>{formatClock(duration)}</span>
    </div>
  );
}
