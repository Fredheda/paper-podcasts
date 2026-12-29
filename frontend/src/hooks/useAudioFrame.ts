import { useEffect, useState, type RefObject } from 'react';

const EVENTS = ['timeupdate', 'seeking', 'emptied'];

/** The audio position, read on every frame while it plays, for smooth drawing. */
export function useAudioFrame(audioRef: RefObject<HTMLAudioElement>, playing: boolean): number {
  const [time, setTime] = useState(0);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    let frame = 0;
    const update = (): void => setTime(audio.currentTime);
    const tick = (): void => {
      update();
      frame = requestAnimationFrame(tick);
    };
    update();
    if (playing) frame = requestAnimationFrame(tick);
    EVENTS.forEach((name) => audio.addEventListener(name, update));
    return () => {
      cancelAnimationFrame(frame);
      EVENTS.forEach((name) => audio.removeEventListener(name, update));
    };
  }, [audioRef, playing]);

  return time;
}
