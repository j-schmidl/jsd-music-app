import { useCallback, useEffect, useRef } from 'react';
import type { GuitarVoicing } from '../lib/chordLibrary';
import { STRUM_GAP_MS, strumFrequencies } from '../lib/guitarStrum';
import { playFrequency } from '../lib/tone';

const STRUM_NOTE_MS = 1600;

/**
 * Strums a voicing low to high. The first string starts inside the tap (iOS only lets audio
 * start in a user gesture); the rest follow on timers, which stop() and unmounting clear.
 */
export function useStrum() {
  const timers = useRef<number[]>([]);

  const stop = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  }, []);

  const play = useCallback(
    (voicing: GuitarVoicing) => {
      stop();
      strumFrequencies(voicing).forEach((freq, i) => {
        if (i === 0) playFrequency(freq, STRUM_NOTE_MS);
        else {
          timers.current.push(
            window.setTimeout(() => playFrequency(freq, STRUM_NOTE_MS), i * STRUM_GAP_MS),
          );
        }
      });
    },
    [stop],
  );

  useEffect(() => stop, [stop]);

  return { play, stop };
}
