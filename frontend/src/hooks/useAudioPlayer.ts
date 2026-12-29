import { useState, type RefObject } from 'react';
import { API_BASE_URL } from '../api';
import type { LibraryItem } from '../types';

const SPEEDS = [1, 1.25, 1.5, 1.75, 2];

export type PlayerControls = {
  loadedPaper: LibraryItem | null;
  playing: boolean;
  speed: number;
  /** Starts this paper, or pauses and resumes it when it is already loaded. */
  toggle: (paper: LibraryItem) => void;
  skip: (seconds: number) => void;
  cycleSpeed: () => void;
  setPlaying: (playing: boolean) => void;
};

export function useAudioPlayer(audioRef: RefObject<HTMLAudioElement>): PlayerControls {
  const [loadedPaper, setLoadedPaper] = useState<LibraryItem | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(SPEEDS[0]);

  function toggle(paper: LibraryItem): void {
    const audio = audioRef.current;
    if (!audio) return;

    // After a failed load, only setting the source again lets it play.
    if (loadedPaper?.arxiv_id !== paper.arxiv_id || audio.error) {
      audio.src = `${API_BASE_URL}${paper.audio_url}`;
      setLoadedPaper(paper);
    } else if (!audio.paused) {
      audio.pause();
      return;
    }
    // A failed load is reported by the element's error event, and an
    // interrupted play() (paper switched while loading) is not a failure.
    audio.play().catch(() => undefined);
  }

  function skip(seconds: number): void {
    const audio = audioRef.current;
    if (audio) audio.currentTime += seconds;
  }

  function cycleSpeed(): void {
    const audio = audioRef.current;
    if (!audio) return;
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    // Loading another paper resets playbackRate to defaultPlaybackRate.
    audio.defaultPlaybackRate = next;
    audio.playbackRate = next;
    setSpeed(next);
  }

  return { loadedPaper, playing, speed, toggle, skip, cycleSpeed, setPlaying };
}
