import { useEffect, useState, type RefObject } from 'react';

export type AudioTime = { time: number; duration: number | null };

const START: AudioTime = { time: 0, duration: null };
const EVENTS = ['timeupdate', 'durationchange', 'seeking', 'emptied'];

/** Call this in the smallest component that shows the time: it re-renders on every tick. */
export function useAudioTime(audioRef: RefObject<HTMLAudioElement>): AudioTime {
  const [audioTime, setAudioTime] = useState(START);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const update = (): void =>
      setAudioTime({ time: audio.currentTime, duration: Number.isFinite(audio.duration) ? audio.duration : null });
    update();
    EVENTS.forEach((name) => audio.addEventListener(name, update));
    return () => EVENTS.forEach((name) => audio.removeEventListener(name, update));
  }, [audioRef]);

  return audioTime;
}
