import { useEffect, useState, type RefObject } from 'react';

const EVENTS = ['timeupdate', 'durationchange', 'seeking', 'emptied'];

/** Lives in the seek bars, so a clock tick re-renders them and not the whole page. */
export function useAudioTime(audioRef: RefObject<HTMLAudioElement>): { time: number; duration: number | null } {
  const [state, setState] = useState<{ time: number; duration: number | null }>({ time: 0, duration: null });

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const update = (): void =>
      setState({ time: audio.currentTime, duration: Number.isFinite(audio.duration) ? audio.duration : null });
    update();
    EVENTS.forEach((name) => audio.addEventListener(name, update));
    return () => EVENTS.forEach((name) => audio.removeEventListener(name, update));
  }, [audioRef]);

  return state;
}
